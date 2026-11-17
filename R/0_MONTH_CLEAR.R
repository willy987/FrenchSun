# ============================================================
# Packages
# ============================================================

library(sf)
library(arrow)
library(raster)
library(feather)
library(dplyr)
library(data.table)
library(terra)

# ============================================================
# Functions cgrad: Gradient du DEM
# x = composante Est-Ouest
# y = composante Nord-Sud
# z = composante verticale
# ============================================================

cgrad <- function(dem, dlx = 0, dly = dlx, cArea = FALSE) {
  if (nargs() < 1) {
    cat('USAGE: cgrad(dem, dx, dly=dlx, cArea=FALSE) /n')
    return()
  }
  if ('RasterLayer' %in% class(dem)) {
    dlx <- raster::res(dem)[1]
    dly <- raster::res(dem)[2]
    dem <- raster::as.matrix(dem)
  }
  if (dlx == 0) {
    cat('Input data is not a RasterLayer, then I need the DEM resolution dlx /n')
    return()
  }
  mm <- as.matrix(dem)
  rows <- nrow(mm)
  cols <- ncol(mm)
  cellgr <- array(dim = c(rows, cols, 3))
  md <- mm[-rows, -1]
  mr <- mm[-1, -cols]
  mrd <- mm[-1, -1]
  cellgr[-rows, -cols, 2] <- 0.5 * dlx * (mm[-rows, -cols] + md - mr - mrd)
  cellgr[-rows, -cols, 1] <- 0.5 * dly * (mm[-rows, -cols] - md + mr - mrd)
  cellgr[-rows, -cols, 3] <- dlx * dly
  cellgr[rows, , ] <- cellgr[(rows - 1), , ]
  cellgr[, cols, ] <- cellgr[, (cols - 1), ]
  cellArea <- sqrt(cellgr[, , 1]^2 + cellgr[, , 2]^2 + cellgr[, , 3]^2)
  if (cArea) {
    return(cellArea)
  }
  for (i in 1:3) cellgr[, , i] <- cellgr[, , i] / cellArea
  return(cellgr)
}

# ============================================================
# Variables
# ============================================================

setwd('C:/Users/William/Documents/IRRADIANCE/DATA/')
CRS_ETRS89 <- CRS('+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')

zones <- sprintf('%02d', 0:64) # 0:64
months <- sprintf('%02d', 1:12) # 1:12
hours <- sprintf('h%02d', 0:23) # 0:23

# ============================================================
# Répertoire temporaire pour les rasters
# ============================================================

temp_raster_dir <- file.path(tempdir(), 'IRRADIANCE_RASTERS')
temp_GHI_dir <- file.path(temp_raster_dir, 'GHI')
temp_GTI_dir <- file.path(temp_raster_dir, 'GTI')
dir.create(temp_GHI_dir, recursive = TRUE, showWarnings = FALSE)
dir.create(temp_GTI_dir, recursive = TRUE, showWarnings = FALSE)

# ============================================================
# Data
# ============================================================

DNIs <- list.files(path = 'SOLAR_DATA/1_MONTHLY/DIR/DNI')
BHIs <- list.files(path = 'SOLAR_DATA/1_MONTHLY/DIR/BHI')
DHIs <- list.files(path = 'SOLAR_DATA/1_MONTHLY/DIF/DHI')
DEM <- raster('DEM/DEM_FR_90m_ETRS89.tif')
zones_shp <- st_read('EMPRISE/ZONE/ZONE_FR_ETRS89.shp')
sunvec_files <- list.files(path = 'SOLAR_DATA/SUNVEC/')
shade_files <- list.files(path = 'SOLAR_DATA/SHADE/')

# ==========================================================
# Calcul des moyennes mensuelles
# ==========================================================

for (month in months) {
  
  message('Mois ', month)
  
  # ============================================================
  # Computing par zone
  # ============================================================
  
  for (zone in zones) {
    
    message(' Zone ', zone)
    
    # ==========================================================
    # Extraction de la zone
    # ==========================================================
    
    zone_shp <- zones_shp[zones_shp$id == as.numeric(zone),]
    zone_rast <- crop(DEM, zone_shp)
    zone_rast_df <- data.frame(rasterToPoints(zone_rast, spatial = FALSE))
    spdf <- SpatialPointsDataFrame(zone_rast_df[, 1:2], zone_rast_df[, 1:2])
    projection(spdf) <- CRS_ETRS89
    zone_xy_df <- zone_rast_df[,1:2]
    dataframe <- data.table(height = zone_rast_df[])
    
    rm(zone_shp, zone_rast_df)
    gc()
    
    # ==========================================================
    # Gradient du terrain
    # ==========================================================
    
    CGRAD <- cgrad(zone_rast, 90)
    CGRADX <- raster(CGRAD[, , 1])
    extent(CGRADX) <- extent(zone_rast)
    CGRADX_values <- extract(CGRADX, spdf, method = 'simple')
    CGRADY <- raster(CGRAD[, , 2])
    extent(CGRADY) <- extent(zone_rast)
    CGRADY_values <- extract(CGRADY, spdf, method = 'simple')
    CGRADZ <- raster(CGRAD[, , 3])
    extent(CGRADZ) <- extent(zone_rast)
    CGRADZ_values <- extract(CGRADZ, spdf, method = 'simple')
    
    rm(CGRAD, CGRADX, CGRADY, CGRADZ, spdf, zone_rast)
    gc()
    
    # ====================================================
    # DHI
    # ====================================================
    
    message('  DHI')
    
    fichiers_filtres <- DHIs[substr(DHIs, 15, 16) == zone & substr(DHIs, 22, 23) == month]
    tables <- lapply(fichiers_filtres, function(fichier) {
      df <- read_parquet(file.path('SOLAR_DATA/1_MONTHLY/DIF/DHI', fichier))
      setDT(df)
      return(df)
    })
    n_lignes <- nrow(tables[[1]])
    n_colonnes <- ncol(tables[[1]])
    somme <- data.table(matrix(0, nrow = n_lignes, ncol = n_colonnes))
    colnames(somme) <- colnames(tables[[1]])
    compte <- copy(somme)
    for (table in tables) {
      for (col in names(table)) {
        somme[, (col) := get(col) + ifelse(is.na(table[[col]]), 0, table[[col]])]
        compte[, (col) := get(col) + !is.na(table[[col]])]
      }
    }
    DHI <- copy(somme)
    for (col in names(DHI)) {
      DHI[, (col) := ifelse(compte[[col]] == 0, NA, somme[[col]] / compte[[col]])]
    }
    DHI[, names(DHI) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
    DHI_export <- copy(DHI)
    DHI_export[, names(DHI_export) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
    write_parquet(DHI_export, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIF/DHI/DHI_CLEAR_ZONE', zone, '_', month))
    
    rm(DHI_export, fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col)
    gc()
    
    # ====================================================
    # BHI
    # ====================================================
    
    message('  BHI')
    
    fichiers_filtres <- BHIs[substr(BHIs, 15, 16) == zone & substr(BHIs, 22, 23) == month]
    tables <- lapply(fichiers_filtres, function(fichier) {
      df <- read_parquet(file.path('SOLAR_DATA/1_MONTHLY/DIR/BHI', fichier))
      setDT(df)
      return(df)
    })
    n_lignes <- nrow(tables[[1]])
    n_colonnes <- ncol(tables[[1]])
    somme <- data.table(matrix(0, nrow = n_lignes, ncol = n_colonnes))
    colnames(somme) <- colnames(tables[[1]])
    compte <- copy(somme)
    for (table in tables) {
      for (col in names(table)) {
        somme[, (col) := get(col) + ifelse(is.na(table[[col]]), 0, table[[col]])]
        compte[, (col) := get(col) + !is.na(table[[col]])]
      }
    }
    BHI <- copy(somme)
    for (col in names(BHI)) {
      BHI[, (col) := ifelse(compte[[col]] == 0, NA, somme[[col]] / compte[[col]])]
    }
    BHI[, names(BHI) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
    BHI_export <- copy(BHI)
    BHI_export[, names(BHI_export) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
    write_parquet(BHI_export, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/BHI/BHI_CLEAR_ZONE', zone, '_', month))
    
    rm(BHI_export, fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col)
    gc()
    
    # ====================================================
    # GHI
    # ====================================================
    
    message('  GHI')
    
    GHI <- data.table(BHI + DHI)
    GHI[, day := rowSums(.SD, na.rm = TRUE), .SDcols = hours]
    GHI[, names(GHI) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
    
    write_parquet(GHI, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/GLO/GHI/GHI_CLEAR_ZONE', zone, '_', month, '.parquet'))
    
    # ====================================================
    # Conversion GHI en Raster temporaire
    # ====================================================
    
    GHI_df <- data.frame(zone_xy_df, GHI$day)
    GHI_raster <- terra::rast(GHI_df, type = 'xyz')
    terra::crs(GHI_raster) <- CRS_ETRS89@projargs
    temp_GHI_file <- file.path(temp_GHI_dir, paste0('GHI_CLEAR_zone', zone, '_', month, '.tif'))
    terra::writeRaster(GHI_raster, temp_GHI_file, overwrite = TRUE, datatype = 'FLT4S')
    if (!file.exists(temp_GHI_file)) {
      stop('Le raster GHI temporaire n’a pas été créé : ', temp_GHI_file)
    }
    
    rm(GHI_df, GHI_raster, GHI, BHI, temp_GHI_file)
    gc()
    
    # ====================================================
    # DNI
    # A sauvegarder pour calculer le PV avec un LIDAR
    # ====================================================
    
    message('  DNI')
    
    fichiers_filtres <- DNIs[substr(DNIs, 15, 16) == zone & substr(DNIs, 22, 23) == month]
    tables <- lapply(fichiers_filtres, function(fichier) {
      df <- read_parquet(file.path('SOLAR_DATA/1_MONTHLY/DIR/DNI', fichier))
      setDT(df)
      return(df)
    })
    n_lignes <- nrow(tables[[1]])
    n_colonnes <- ncol(tables[[1]])
    somme <- data.table(matrix(0, nrow = n_lignes, ncol = n_colonnes))
    colnames(somme) <- colnames(tables[[1]])
    compte <- copy(somme)
    for (table in tables) {
      for (col in names(table)) {
        somme[, (col) := get(col) + ifelse(is.na(table[[col]]), 0, table[[col]])]
        compte[, (col) := get(col) + !is.na(table[[col]])]
      }
    }
    DNI <- copy(somme)
    for (col in names(DNI)) {
      DNI[, (col) := ifelse(compte[[col]] == 0, NA, somme[[col]] / compte[[col]])]
    }
    DNI[, names(DNI) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
    DNI_export <- copy(DNI)
    DNI_export[, names(DNI_export) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
    write_parquet(DNI_export, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/DNI/DNI_CLEAR_ZONE', zone, '_', month, '.parquet'))
    
    rm(DNI_export, fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col)
    gc()
    
    # ====================================================
    # DNI_HSH_SHADE & DNI_SHADE
    # ====================================================
    
    DNI_SHADE <- data.table(matrix(nrow = nrow(dataframe), ncol = 1))
    DNI_HSH_SHADE <- data.table(matrix(nrow = nrow(dataframe), ncol = 1))
    
    for (hour in hours) {
      
      # ====================================================
      # Vecteur solaire
      # ====================================================
      
      sunvec_file <- sunvec_files[substr(sunvec_files, 12, 13) == zone & substr(sunvec_files, 15, 16) == month & substr(sunvec_files, 19, 20) == substr(hour, 2, 3)]
      if (length(sunvec_file) != 1) {
        warning('Fichier SUNVEC introuvable ou non unique : zone ', zone, ' mois ', month, ' heure ', hour)
        next
      }
      sunvec <- data.table(read_parquet(file.path('SOLAR_DATA/SUNVEC', sunvec_file)))
      
      # ====================================================
      # Cosinus de l'angle d'incidence sur le terrain
      # ====================================================
      
      hsh <- CGRADX_values * sunvec[[1]] + CGRADY_values * sunvec[[2]] + CGRADZ_values * sunvec[[3]]
      hsh <- pmax(0, hsh)
      
      rm(sunvec, sunvec_file)
      
      # ======================================================
      # Ombrage du 15 du mois
      # ======================================================
      
      shade_file <- shade_files[substr(shade_files, 11, 12) == zone & substr(shade_files, 14, 15) == month]
      if (length(shade_file) != 1) {
        warning('Fichier SHADE introuvable ou non unique : zone ', zone, ' mois ', month)
        next
      }
      shade <- data.table(read_parquet(file.path('SOLAR_DATA/SHADE', shade_file)))
      
      # ======================================================
      # Calcul
      # ======================================================
      
      DNI_SHADE[, (hour) := round(DNI[[hour]] * hsh * shade[[hour]])]
      DNI_HSH_SHADE[, (hour) := round(DNI[[hour]] * hsh * shade[[hour]])]
      
      rm(hsh, shade, shade_file)
      gc()
    }
    
    # ====================================================
    # DNI_SHADE
    # ====================================================
    
    message('  DNI_SHADE')
    
    DNI_SHADE[, (1) := NULL]
    DNI_SHADE[, day := rowSums(.SD, na.rm = TRUE), .SDcols = hours]
    DNI_SHADE[, names(DNI_SHADE) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
    write_parquet(DNI_SHADE, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/DNI_SHADE/DNI_CLEAR_SHADE_ZONE', zone, '_', month, '.parquet'))
    
    # ====================================================
    # DNI_HSH_SHADE
    # ====================================================
    
    message('  DNI_HSH_SHADE')
    
    DNI_HSH_SHADE[, (1) := NULL]
    DNI_HSH_SHADE[, day := rowSums(.SD, na.rm = TRUE), .SDcols = hours]
    DNI_HSH_SHADE_export <- copy(DNI_HSH_SHADE)
    DNI_HSH_SHADE_export[, names(DNI_HSH_SHADE_export) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
    write_parquet(DNI_HSH_SHADE_export, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/DNI_HSH_SHADE/DNI_CLEAR_HSH_SHADE_ZONE', zone, '_', month, '.parquet'))
    
    rm(DNI_HSH_SHADE_export, DNI_SHADE, DNI, hour)
    gc()
    
    # ====================================================
    # GTI
    # ====================================================
    
    message('  GTI')
    
    GTI <- data.table(DNI_HSH_SHADE + DHI)
    GTI[, day := rowSums(.SD, na.rm = TRUE), .SDcols = hours]
    GTI[, names(GTI) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
    write_parquet(GTI, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/GLO/GTI/GTI_CLEAR_ZONE', zone, '_', month, '.parquet'))

    rm(DNI_HSH_SHADE, DHI)
    gc()
    
    # ====================================================
    # Conversion GTI en Raster temporaire
    # ====================================================
    
    GTI_df <- data.frame(zone_xy_df, GTI$day)
    GTI_raster <- terra::rast(GTI_df, type = 'xyz')
    terra::crs(GTI_raster) <- CRS_ETRS89@projargs
    temp_GTI_file <- file.path(temp_GTI_dir, paste0('GTI_CLEAR_zone', zone, '_', month, '.tif'))
    terra::writeRaster(GTI_raster, temp_GTI_file, overwrite = TRUE, datatype = 'FLT4S')
    if (!file.exists(temp_GTI_file)) {
      stop('Le raster GTI temporaire n’a pas été créé : ', temp_GTI_file)
    }
    
    rm(GTI_df, GTI_raster, GTI, temp_GTI_file)
    gc()
  }
  
  # ==========================================================
  # Nettoyage de la zone
  # ==========================================================
  
  rm(zone, zone_xy_df, dataframe, CGRADX_values, CGRADY_values, CGRADZ_values)
  gc()
  
  # ==========================================================
  # Merge GHI_CLEAR
  # ==========================================================
  
  message('   Merge GHI')
  
  GHI_files <- file.path(temp_GHI_dir, paste0('GHI_CLEAR_zone', zones, '_', month, '.tif'))
  GHI_files_manquants <- GHI_files[!file.exists(GHI_files)]
  if (length(GHI_files_manquants) > 0) {
    print(GHI_files_manquants)
    stop('Un ou plusieurs rasters GHI temporaires sont manquants pour le mois ', month)
  }
  GHI_rasters <- lapply(GHI_files, terra::rast)
  if (length(GHI_rasters) == 1) {
    GHI_MERGE <- GHI_rasters[[1]]
  } else {
    merge_args <- c(list(x = GHI_rasters[[1]], y = GHI_rasters[[2]]), unname(GHI_rasters[-c(1, 2)]))
    GHI_MERGE <- do.call(terra::merge, merge_args)
    rm(merge_args)
  }
  
  # EXPORT RASTER WGS84
  output_GHI_WGS84 <- paste0('C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/GHI_CLEAR_', month, '_WGS84.tif')
  GHI_MERGE_WGS84 <- terra::project(GHI_MERGE, 'EPSG:4326', method = 'near')
  GHI_MERGE_WGS84 <- terra::ifel(GHI_MERGE_WGS84 <= 0, NA, GHI_MERGE_WGS84)
  terra::writeRaster(GHI_MERGE_WGS84, output_GHI_WGS84, overwrite = TRUE, datatype = 'INT2U')
  
  # STATS MENSUELLE PAR DEPARTEMENT
  deps_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GHI_CLEAR_DEP.parquet')))
  for (dep in deps_shp$code_insee){
    print(paste('Departement', dep))
    dep_data <- deps_shp[deps_shp$code_insee == dep, ]
    dep_data <- crop(GHI_MERGE, dep_data)
    dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
    dep_data <- data.table(dep_data)
    dep_data <- floor(colMeans(dep_data[, .SD], na.rm = FALSE))
    deps_list[code_insee == dep, (month) := dep_data]
  }
  write_parquet(deps_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GHI_CLEAR_DEP.parquet'))
  
  # STATS MENSUELLE PAR COMMUNE
  coms_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GHI_CLEAR_COM.parquet')))
  for (com in coms_shp$code_insee){
    print(paste('Commune', com))
    com_data <- coms_shp[coms_shp$code_insee == com, ]
    com_data <- crop(GHI_MERGE, com_data)
    com_data <- as.data.frame(as.points(com_data, values = TRUE))
    com_data <- data.table(com_data)
    com_data <- floor(colMeans(com_data[, .SD], na.rm = FALSE))
    coms_list[code_insee == com, (month) := com_data]
  }
  write_parquet(coms_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GHI_CLEAR_COM.parquet'))
  
  unlink(GHI_files)
  rm(GHI_files_manquants, GHI_rasters, GHI_MERGE, GHI_MERGE_WGS84, output_GHI_WGS84, GHI_files, dep_data, deps_list, com_data, coms_list)
  gc()
  
  # ==========================================================
  # Merge GTI_CLEAR
  # ==========================================================
  
  message('   Merge GTI')
  
  GTI_files <- file.path(temp_GTI_dir, paste0('GTI_CLEAR_zone', zones, '_', month, '.tif'))
  GTI_files_manquants <- GTI_files[!file.exists(GTI_files)]
  if (length(GTI_files_manquants) > 0) {
    print(GTI_files_manquants)
    stop('Un ou plusieurs rasters GTI temporaires sont manquants pour le mois ', month)
  }
  GTI_rasters <- lapply(GTI_files, terra::rast)
  if (length(GTI_rasters) == 1) {
    GTI_MERGE <- GTI_rasters[[1]]
  } else {
    merge_args <- c(list(x = GTI_rasters[[1]], y = GTI_rasters[[2]]), unname(GTI_rasters[-c(1, 2)]))
    GTI_MERGE <- do.call(terra::merge, merge_args)
    rm(merge_args)
  }
  
  # EXPORT RASTER WGS84
  output_GTI_WGS84 <- paste0('C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/GTI_CLEAR_', month, '_WGS84.tif')
  GTI_MERGE_WGS84 <- terra::project(GTI_MERGE, 'EPSG:4326', method = 'near')
  GTI_MERGE_WGS84 <- terra::ifel(GTI_MERGE_WGS84 <= 0, NA, GTI_MERGE_WGS84)
  terra::writeRaster(GTI_MERGE_WGS84, output_GTI_WGS84, overwrite = TRUE, datatype = 'INT2U')
  
  # STATS MENSUELLE PAR DEPARTEMENT
  deps_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GTI_CLEAR_DEP.parquet')))
  for (dep in deps_shp$code_insee){
    print(paste('Departement', dep))
    dep_data <- deps_shp[deps_shp$code_insee == dep, ]
    dep_data <- crop(GTI_MERGE, dep_data)
    dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
    dep_data <- data.table(dep_data)
    dep_data <- floor(colMeans(dep_data[, .SD], na.rm = FALSE))
    deps_list[code_insee == dep, (month) := dep_data]
  }
  write_parquet(deps_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GTI_CLEAR_DEP.parquet'))
  
  # STATS MENSUELLE PAR COMMUNE
  coms_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GTI_CLEAR_COM.parquet')))
  for (com in coms_shp$code_insee){
    print(paste('Commune', com))
    com_data <- coms_shp[coms_shp$code_insee == com, ]
    com_data <- crop(GTI_MERGE, com_data)
    com_data <- as.data.frame(as.points(com_data, values = TRUE))
    com_data <- data.table(com_data)
    com_data <- floor(colMeans(com_data[, .SD], na.rm = FALSE))
    coms_list[code_insee == com, (month) := com_data]
  }
  write_parquet(coms_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GTI_CLEAR_COM.parquet'))
  
  unlink(GTI_files)
  rm(GTI_files_manquants, GTI_rasters, GTI_MERGE, GTI_MERGE_WGS84, output_GTI_WGS84, GTI_files, cloud_mean, dep_data, deps_list, com_data, coms_list)
  gc()
}

# ============================================================
# Suppression du répertoire temporaire
# ============================================================

unlink(temp_raster_dir, recursive = TRUE)
rm(temp_GHI_dir, temp_GTI_dir, temp_raster_dir)
gc()