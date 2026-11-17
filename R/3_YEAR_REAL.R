# ============================================================
# Packages
# ============================================================

library(sf)
library(raster)
library(terra)
library(data.table)
library(arrow)

# ============================================================
# Variables
# ============================================================

setwd('C:/Users/William/Documents/IRRADIANCE/IRRADIANCE/DATA/')
CRS_ETRS89 <- CRS('+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')
zones <- sprintf("%02d", 0:64)

# ============================================================
# Data
# ============================================================

DHIs <- list.files(path = 'SOLAR_DATA/2_MONTH/DIF/DHI')[substr(list.files(path = 'SOLAR_DATA/2_MONTH/DIF/DHI'), 5, 8) == 'REAL']
DNIs <- list.files(path = 'SOLAR_DATA/2_MONTH/DIR/DNI')[substr(list.files(path = 'SOLAR_DATA/2_MONTH/DIR/DNI'), 5, 8) == 'REAL']
DNIs_SHADE <- list.files(path = 'SOLAR_DATA/2_MONTH/DIR/DNI_SHADE')[substr(list.files(path = 'SOLAR_DATA/2_MONTH/DIR/DNI_SHADE'), 5, 8) == 'REAL']
GHIs <- list.files(path = 'SOLAR_DATA/2_MONTH/GLO/GHI')[substr(list.files(path = 'SOLAR_DATA/2_MONTH/GLO/GHI'), 5, 8) == 'REAL']
GTIs <- list.files(path = 'SOLAR_DATA/2_MONTH/GLO/GTI')[substr(list.files(path = 'SOLAR_DATA/2_MONTH/GLO/GTI'), 5, 8) == 'REAL']
shapefile <- st_read('EMPRISE/ZONE/ZONE_FR_ETRS89.shp')
DEM <- raster('DEM/DEM_FR_90m_ETRS89.tif')
deps_shp <- st_read('EMPRISE/DEPARTEMENT/DEPARTEMENT_ETRS89.shp')
coms_shp <- st_read('EMPRISE/COMMUNE/COMMUNE_ETRS89.shp')

# ============================================================
# Répertoire temporaire pour les rasters
# ============================================================

temp_raster_dir <- file.path(tempdir(), "IRRADIANCE_YEAR_RASTERS")
temp_GHI_dir <- file.path(temp_raster_dir, "GHI")
temp_GTI_dir <- file.path(temp_raster_dir, "GTI")
dir.create(temp_GHI_dir, recursive = TRUE, showWarnings = FALSE)
dir.create(temp_GTI_dir, recursive = TRUE, showWarnings = FALSE)

# ============================================================
# Computing par zone
# ============================================================

for (zone in zones) {
  
  message('Zone ', zone)
  
  # ==========================================================
  # Extraction de la zone
  # ==========================================================
  
  zone_shp <- shapefile[shapefile$id == as.numeric(zone), ]
  zone_xy <- crop(DEM, zone_shp)
  zone_xy_df <- data.frame(rasterToPoints(zone_xy, spatial = FALSE))
  zone_xy_df <- zone_xy_df[, 1:2]
  
  rm(zone_shp, zone_xy)
  
  # ==========================================================
  # DHI
  # ==========================================================
  
  message(" DHI")
  
  fichiers_filtres <- DHIs[substr(DHIs, 14, 15) == zone]
  tables <- lapply(fichiers_filtres, function(fichier) {
    df <- read_parquet(file.path('SOLAR_DATA/2_MONTH/DIF/DHI', fichier))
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
    DHI[, (col) := ifelse(compte[[col]] < length(tables), NA, somme[[col]] / compte[[col]])]
  }
  DHI[, names(DHI) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
  DHI[, names(DHI) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
  write_parquet(DHI, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/3_YEAR/DIF/DHI/DHI_REAL_ZONE', zone, '_00.parquet'))
  
  rm(fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col, DHI)
  
  # ==========================================================
  # DNI
  # ==========================================================
  
  message(" DNI")
  
  fichiers_filtres <- DNIs[substr(DNIs, 14, 15) == zone]
  tables <- lapply(fichiers_filtres, function(fichier) {
    df <- read_parquet(file.path('SOLAR_DATA/2_MONTH/DIR/DNI', fichier))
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
    DNI[, (col) := ifelse(compte[[col]] < length(tables), NA, somme[[col]] / compte[[col]])]
  }
  DNI[, names(DNI) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
  DNI[, names(DNI) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
  write_parquet(DNI, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/3_YEAR/DIR/DNI/DNI_REAL_ZONE', zone, '_00.parquet'))
  
  rm(fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col, DNI)
  
  # ==========================================================
  # DNI_SHADE
  # ==========================================================
  
  message(" DNI_SHADE")
  
  fichiers_filtres <- DNIs_SHADE[substr(DNIs_SHADE, 20, 21) == zone]
  tables <- lapply(fichiers_filtres, function(fichier) {
    df <- read_parquet(file.path('SOLAR_DATA/2_MONTH/DIR/DNI_SHADE', fichier))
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
  DNI_SHADE <- copy(somme)
  for (col in names(DNI_SHADE)) {
    DNI_SHADE[, (col) := ifelse(compte[[col]] < length(tables), NA, somme[[col]] / compte[[col]])]
  }
  DNI_SHADE[, names(DNI_SHADE) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
  DNI_SHADE[, names(DNI_SHADE) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
  write_parquet(DNI_SHADE, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/3_YEAR/DIR/DNI_SHADE/DNI_REAL_SHADE_ZONE', zone, '_00.parquet'))
  
  rm(fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col, DNI_SHADE)
  
  # ==========================================================
  # GHI
  # ==========================================================
  
  message(" GHI")
  
  fichiers_filtres <- GHIs[substr(GHIs, 14, 15) == zone]  
  tables <- lapply(fichiers_filtres, function(fichier) {
    df <- read_parquet(file.path('SOLAR_DATA/2_MONTH/GLO/GHI', fichier))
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
  GHI <- copy(somme)
  for (col in names(GHI)) {
    GHI[, (col) := ifelse(compte[[col]] < length(tables), NA, somme[[col]] / compte[[col]])]
  }
  GHI[, names(GHI) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
  GHI[, names(GHI) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
  write_parquet(GHI, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/3_YEAR/GLO/GHI/GHI_REAL_ZONE', zone, '_00.parquet'))
  
  rm(fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col)
  
  # ==========================================================
  # Conversion GHI en raster temporaire
  # ==========================================================
  
  GHI_df <- data.frame(zone_xy_df, GHI$day)
  GHI_raster <- terra::rast(GHI_df, type = "xyz")
  terra::crs(GHI_raster) <- CRS_ETRS89@projargs
  temp_GHI_file <- file.path(temp_GHI_dir, paste0("GHI_REAL_zone", zone, "_00.tif"))
  terra::writeRaster(GHI_raster, temp_GHI_file, overwrite = TRUE, datatype = 'FLT4S')
  if (!file.exists(temp_GHI_file)) {
    stop('Le raster GHI temporaire n’a pas été créé : ', temp_GHI_file)
  }
  
  rm(GHI_df, GHI_raster, GHI, temp_GHI_file)
  
  # ==========================================================
  # GTI
  # ==========================================================
  
  message(" GTI")
  
  fichiers_filtres <- GTIs[substr(GTIs, 14, 15) == zone]
  tables <- lapply(fichiers_filtres, function(fichier) {
    df <- read_parquet(file.path('SOLAR_DATA/2_MONTH/GLO/GTI', fichier))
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
  GTI <- copy(somme)
  for (col in names(GTI)) {
    GTI[, (col) := ifelse(compte[[col]] < length(tables), NA, somme[[col]] / compte[[col]])]
  }
  GTI[, names(GTI) := lapply(.SD, function(x) if (is.numeric(x)) round(x, 0) else x)]
  GTI[, names(GTI) := lapply(.SD, function(x) replace(x, !is.na(x) & x <= 0, NA))]
  write_parquet(GTI, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/3_YEAR/GLO/GTI/GTI_REAL_ZONE', zone, '_00.parquet'))
  
  rm(fichiers_filtres, tables, n_lignes, n_colonnes, somme, compte, table, col)
  
  # ==========================================================
  # Conversion GTI en raster temporaire
  # ==========================================================
  
  GTI_df <- data.frame(zone_xy_df, GTI$day)
  GTI_raster <- terra::rast(GTI_df, type = "xyz")
  terra::crs(GTI_raster) <- CRS_ETRS89@projargs
  temp_GTI_file <- file.path(temp_GTI_dir, paste0("GTI_REAL_zone", zone, "_00.tif"))
  terra::writeRaster(GTI_raster, temp_GTI_file, overwrite = TRUE, datatype = 'FLT4S')
  if (!file.exists(temp_GTI_file)) {
    stop('Le raster GTI temporaire n’a pas été créé : ', temp_GTI_file)
  }
  
  rm(GTI_df, GTI_raster, GTI, temp_GTI_file, zone_xy_df)
  gc()
}

# ============================================================
# Merge GHI REAL
# ============================================================

message('  Merge GHI')

GHI_files <- file.path(temp_GHI_dir, paste0('GHI_REAL_zone', zones, '_00.tif'))
GHI_files_manquants <- GHI_files[!file.exists(GHI_files)]
if (length(GHI_files_manquants) > 0) {
  print(GHI_files_manquants)
  stop('Un ou plusieurs rasters GHI temporaires sont manquants')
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
output_GHI_WGS84 <- 'C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/GHI_REAL_00_WGS84.tif'
GHI_MERGE_WGS84 <- terra::project(GHI_MERGE, 'EPSG:4326', method = 'near')
GHI_MERGE_WGS84 <- terra::ifel(GHI_MERGE_WGS84 <= 0, NA, GHI_MERGE_WGS84)
terra::writeRaster(GHI_MERGE_WGS84, output_GHI_WGS84, overwrite = TRUE, datatype = 'INT2U')

# STATS MENSUELLE PAR DEPARTEMENT
deps_list <- data.table(read_parquet('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GHI_REAL_DEP.parquet'))
for (dep in deps_shp$code_insee){
  print(paste('Departement', dep))
  dep_data <- deps_shp[deps_shp$code_insee == dep, ]
  dep_data <- crop(GHI_MERGE, dep_data)
  dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
  dep_data <- data.table(dep_data)
  dep_data <- floor(colMeans(dep_data[, .SD], na.rm = FALSE))
  deps_list[code_insee == dep, `00` := dep_data]
}
write_parquet(deps_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GHI_REAL_DEP.parquet'))

# STATS MENSUELLE PAR COMMUNE
coms_list <- data.table(data.table(read_parquet('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GTI_REAL_COM.parquet')))
for (com in coms_shp$code_insee){
  print(paste('Commune', com))
  com_data <- coms_shp[coms_shp$code_insee == com, ]
  com_data <- crop(GHI_MERGE, com_data)
  com_data <- as.data.frame(as.points(com_data, values = TRUE))
  com_data <- data.table(com_data)
  com_data <- floor(colMeans(com_data[, .SD], na.rm = FALSE))
  coms_list[code_insee == com, `00` := com_data]
}
write_parquet(coms_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GHI_REAL_COM.parquet'))

unlink(GHI_files)
rm(GHI_files_manquants, GHI_rasters, GHI_MERGE, GHI_MERGE_WGS84, output_GHI_WGS84, GHI_files, dep_data, deps_list, com_data, coms_list)
gc()

# ============================================================
# Merge GTI REAL
# ============================================================

message('  Merge GTI')

GTI_files <- file.path(temp_GTI_dir, paste0('GTI_REAL_zone', zones, '_00.tif'))
GTI_files_manquants <- GTI_files[!file.exists(GTI_files)]
if (length(GTI_files_manquants) > 0) {
  print(GTI_files_manquants)
  stop('Un ou plusieurs rasters GTI temporaires sont manquants')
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
output_GTI_WGS84 <- 'C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/GTI_REAL_00_WGS84.tif'
GTI_MERGE_WGS84 <- terra::project(GTI_MERGE, 'EPSG:4326', method = 'near')
GTI_MERGE_WGS84 <- terra::ifel(GTI_MERGE_WGS84 <= 0, NA, GTI_MERGE_WGS84)
terra::writeRaster(GTI_MERGE_WGS84, output_GTI_WGS84, overwrite = TRUE, datatype = 'INT2U')

# STATS MENSUELLE PAR DEPARTEMENT
deps_list <- data.table(read_parquet('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GTI_REAL_DEP.parquet'))
for (dep in deps_shp$code_insee){
  print(paste('Departement', dep))
  dep_data <- deps_shp[deps_shp$code_insee == dep, ]
  dep_data <- crop(GTI_MERGE, dep_data)
  dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
  dep_data <- data.table(dep_data)
  dep_data <- floor(colMeans(dep_data[, .SD], na.rm = FALSE))
  deps_list[code_insee == dep, `00` := dep_data]
}
write_parquet(deps_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GTI_REAL_DEP.parquet'))

# STATS MENSUELLE PAR COMMUNE
coms_list <- data.table(data.table(read_parquet('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GTI_REAL_COM.parquet')))
for (com in coms_shp$code_insee){
  print(paste('Commune', com))
  com_data <- coms_shp[coms_shp$code_insee == com, ]
  com_data <- crop(GTI_MERGE, com_data)
  com_data <- as.data.frame(as.points(com_data, values = TRUE))
  com_data <- data.table(com_data)
  com_data <- floor(colMeans(com_data[, .SD], na.rm = FALSE))
  coms_list[code_insee == com, `00` := com_data]
}
write_parquet(coms_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GTI_REAL_COM.parquet'))

unlink(GTI_files)
rm(GTI_files_manquants, GTI_rasters, GTI_MERGE, GTI_MERGE_WGS84, output_GTI_WGS84, GTI_files, dep_data, deps_list, com_data, coms_list)
gc()

# ============================================================
# Supression des rasters temporaires restants
# ============================================================

unlink(temp_raster_dir, recursive = TRUE)
rm(temp_GHI_dir, temp_GTI_dir, temp_raster_dir)
gc()
