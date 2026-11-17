# ============================================================
# Packages
# ============================================================

library(sf)
library(arrow)
library(raster)
library(data.table)
library(terra)
library(dplyr)

# ============================================================
# Variables
# ============================================================

setwd("C:/Users/William/Documents/IRRADIANCE/DATA/")

months <- sprintf("%02d", 1:12)
zones <- sprintf("%02d", 0:64)
jours <- c(31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)

# ============================================================
# Répertoire temporaire pour les rasters
# ============================================================

temp_raster <- file.path(tempdir(), "IRRADIANCE_RASTERS")
temp_GHI_dir <- file.path(temp_raster, "GHI")
temp_GTI_dir <- file.path(temp_raster, "GTI")
dir.create(temp_GHI_dir, recursive = TRUE, showWarnings = FALSE)
dir.create(temp_GTI_dir, recursive = TRUE, showWarnings = FALSE)
DHIs_MONTHLY <- list.files(path = "SOLAR_DATA/1_MONTHLY/DIF/DHI")
BHIs_MONTHLY <- list.files(path = "SOLAR_DATA/1_MONTHLY/DIR/BHI")
GHIs_MONTH <- list.files(path = "SOLAR_DATA/2_MONTH/GLO/GHI")
GTIs_MONTH <- list.files(path = "SOLAR_DATA/2_MONTH/GLO/GTI")
GHIs_YEAR <- list.files(path = "SOLAR_DATA/3_YEAR/GLO/GHI")
GTIs_YEAR <- list.files(path = "SOLAR_DATA/3_YEAR/GLO/GTI")
DEM <- terra::rast("DEM/DEM_FR_90m_ETRS89.tif")
DEM_wgs <- terra::project(DEM, "EPSG:4326", method = "near")
zones_shp <- st_read('EMPRISE/ZONE/ZONE_FR_ETRS89.shp')
dep_shp <- st_read('EMPRISE/DEPARTEMENT/DEPARTEMENT_ETRS89.shp')
dep_pt <- st_read('EMPRISE/DEPARTEMENT/DEPARTEMENT_P_WGS84.shp')
com_shp <- st_read('EMPRISE/COMMUNE/COMMUNE_ETRS89.shp')
com_pt <- st_read('EMPRISE/COMMUNE/COMMUNE_P_WGS84.shp')
ghi_table_dep_list <- list.files(path = 'SOLAR_DATA/DEPARTEMENT/')[grep('GHI_REAL', list.files(path = 'SOLAR_DATA/DEPARTEMENT/'))]
ghi_table_com_list <- list.files(path = 'SOLAR_DATA/COMMUNE/')[grep('GHI_REAL', list.files(path = 'SOLAR_DATA/COMMUNE/'))]

# ============================================================
#  GHI REAL moyennes mensuelles par département depuis 2018
# ============================================================

for (month in months) {
  
  message("Mois ", month)
  
  jour <- jours[as.numeric(month)]

  # Table département + suppression des 4 dernières colonnes
  ghi_table_dep <- read_parquet(
    file.path(
      'SOLAR_DATA/DEPARTEMENT/',
      ghi_table_dep_list[grep(month, ghi_table_dep_list)]
    )
  )
  ghi_table_dep <- ghi_table_dep[, -( (ncol(ghi_table_dep) - 3):ncol(ghi_table_dep) )]
  
  # Table commune + suppression des 4 dernières colonnes
  ghi_table_com <- read_parquet(
    file.path(
      'SOLAR_DATA/COMMUNE/',
      ghi_table_com_list[grep(month, ghi_table_com_list)]
    )
  )
  ghi_table_com <- ghi_table_com[, -( (ncol(ghi_table_com) - 3):ncol(ghi_table_com) )]
  
  # Extraire les dates des noms de fichiers
  dates_BHI <- sub(".*_(\\d{6})\\.parquet$", "\\1", basename(BHIs_MONTHLY[substr(BHIs_MONTHLY, 21, 22) == month & substr(BHIs_MONTHLY, 5, 8) == 'REAL']))
  dates_DHI <- sub(".*_(\\d{6})\\.parquet$", "\\1", basename(DHIs_MONTHLY[substr(DHIs_MONTHLY, 21, 22) == month & substr(DHIs_MONTHLY, 5, 8) == 'REAL']))  
  # Retenir les dates présentes dans les deux listes
  dates <- sort(intersect(dates_BHI, dates_DHI))
  
  for (date in dates) {
    
    message(" Date ", date)
    
    for (zone in zones) {
      
      message("  Zone ", zone)
      
      zone_shp <- zones_shp[zones_shp$id == as.numeric(zone), ]
      zone_rast <- terra::crop(DEM, terra::vect(zone_shp))
      zone_rast_df <- as.data.frame(zone_rast, xy = TRUE, na.rm = TRUE)
      zone_xy_df <- zone_rast_df[, 1:2]
      
      BHI_files <- BHIs_MONTHLY[substr(BHIs_MONTHLY, 21, 22) == month & substr(BHIs_MONTHLY, 14, 15) == zone]
      DHI_files <- DHIs_MONTHLY[substr(DHIs_MONTHLY, 21, 22) == month & substr(DHIs_MONTHLY, 14, 15) == zone]
      
      BHI <- as.data.table(read_parquet(
        file.path('SOLAR_DATA/1_MONTHLY/DIR/BHI', BHI_files[grep(date, BHI_files)])))
      DHI <- as.data.table(read_parquet(
        file.path('SOLAR_DATA/1_MONTHLY/DIF/DHI', DHI_files[grep(date, DHI_files)])))
      GHI_REAL <- data.table(
        zone_xy_df, GHI = round(((BHI + DHI) / 1000) * jour))
      GHI_raster <- terra::rast(GHI_REAL, type = "xyz")
      crs(GHI_raster) <- "EPSG:3035"
      temp_GHI_file <- file.path(temp_GHI_dir, paste0("GHI_REAL_zone", zone, "_", date, ".tif"))
      terra::writeRaster(GHI_raster, temp_GHI_file, overwrite = TRUE, datatype = "FLT4S")
    }
  
    # Fusionner les rasters
    message("   Merge GHI ", month)
    GHI_files <- file.path(temp_GHI_dir, paste0("GHI_REAL_zone", zones, "_", date, ".tif"))
    GHI_files_manquants <- GHI_files[!file.exists(GHI_files)]
    if (length(GHI_files_manquants) > 0) {
      print(GHI_files_manquants)
      stop("Un ou plusieurs rasters GHI temporaires sont manquants pour la date ", date)
    }
    GHI_rasters <- lapply(GHI_files, terra::rast)
    if (length(GHI_rasters) == 1) {
      GHI_MERGE <- GHI_rasters[[1]]
    } else {
      merge_args <- c(list(x = GHI_rasters[[1]], y = GHI_rasters[[2]]), unname(GHI_rasters[-c(1, 2)]))
      GHI_REAL_MERGE <- do.call(terra::merge, merge_args)
      rm(merge_args)
    }
    
    col_mean <- paste0('ghi_', month, '_', substr(date, 1, 4))
    
    # Statistiques mensuelles par département
    for (dep in dep_shp$code_insee){
      print(paste('Departement', dep))
      dep_data <- dep_shp[dep_shp$code_insee == dep, ]
      dep_data <- crop(GHI_REAL_MERGE, dep_data)
      dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
      dep_data <- data.table(dep_data)
      dep_data <- floor(colMeans(dep_data[, .SD], na.rm = FALSE))
      ghi_table_dep[code_insee == dep, (col_mean) := dep_data]
    }
    # Statistiques mensuelle par commune
    for (com in com_shp$code_insee){
      print(paste('Commune', com))
      com_data <- com_shp[com_shp$code_insee == com, ]
      com_data <- crop(GHI_REAL_MERGE, com_data)
      com_data <- as.data.frame(as.points(com_data, values = TRUE))
      com_data <- data.table(com_data)
      com_data <- floor(colMeans(com_data[, .SD], na.rm = FALSE))
      ghi_table_com[code_insee == com, (col_mean) := com_data]
    }
  }
  
  # STAT GLOBALE MENSUELLE
  tables <- c('ghi_table_com', 'ghi_table_dep')
  cols <- names(ghi_table_dep)[substr(names(ghi_table_dep), 5, 6) == month]
  annees <- as.numeric(substr(cols, 8, 11))
  col_mean <- paste0('ghi_', month, '_mean')
  col_ecart <- paste0('ghi_', month, '_ecty')
  col_tendance_an <- paste0('ghi_', month, '_tdan')
  col_tendance_tot <- paste0('ghi_', month, '_tdto')
  
  for (nom in tables) {
    
    table <- get(nom)
    # Moyenne mensuelle totale
    table[, (col_mean) := round(rowMeans(.SD, na.rm = TRUE)), .SDcols = cols]
    # Ecart type
    table[, (col_ecart) := round(apply(.SD, 1, sd, na.rm = TRUE)), .SDcols = cols]
    # Tendance linéaire annuelle
    table[, (col_tendance_an) := {
      y <- as.numeric(unlist(.SD[1]))
      ok <- !is.na(y)
      if (sum(ok) >= 2) {round(unname(coef(lm(y[ok] ~ annees[ok]))[2]))} else {NA_real_}
    }, by = seq_len(nrow(table)), .SDcols = cols]
    # Tendance linéaire totale
    table[, (col_tendance_tot) := round(get(col_tendance_an) * (max(annees) - min(annees)))]
    # Mise à jour de la table d'origine
    assign(nom, table, envir = .GlobalEnv)
  }
  write_parquet(ghi_table_com, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GHI_REAL_COM_', month, '.parquet'))
  write_parquet(ghi_table_dep, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GHI_REAL_DEP_', month, '.parquet'))
  
  # STAT SHAPEFILE TABLE ATTRIBUTAIRE 
  com_pt_table <- com_pt %>%
    left_join(
      ghi_table_com %>%
        dplyr::select(code_insee, mean = paste0('ghi_', month, '_mean')),
      by = "code_insee"
    )
  dep_pt_table <- dep_pt %>%
    left_join(
      ghi_table_dep %>%
        dplyr::select(code_insee, mean = paste0('ghi_', month, '_mean')),
      by = "code_insee"
    )
  pt_fusion <- bind_rows(dep_pt_table,com_pt_table)
  pt_fusion <- bind_rows(dep_pt_table, com_pt_table) %>%
    dplyr::mutate(mean = round(mean, 1))
  pt_fusion <- pt_fusion |> dplyr::select(nom, affichage, mean)
  sf::st_write(
    pt_fusion, 
    paste0('C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/GHI_REAL_LABEL_', month, '.shp'), 
    delete_layer = TRUE,
    layer_options = "ENCODING=UTF-8"
  )
  
  # ============================================================
  # RASTERISER GHI ET GTI REAL
  # ============================================================
  
  for (zone in zones) {
    
    message(" Raster zone ", zone)
    
    zone_shp <- zones_shp[zones_shp$id == as.numeric(zone), ]
    zone_rast <- terra::crop(DEM, terra::vect(zone_shp))
    zone_rast_df <- as.data.frame(zone_rast, xy = TRUE, na.rm = TRUE)
    zone_xy_df <- zone_rast_df[, 1:2]
    
    for (type in c("GHI", "GTI")) {
      
      fichiers <- if (type == "GHI") GHIs_MONTH else GTIs_MONTH
      dossier <- file.path("SOLAR_DATA/2_MONTH/GLO", type)
      temp_dir <- if (type == "GHI") temp_GHI_dir else temp_GTI_dir
      
      fichier <- fichiers[
        substr(fichiers, 5, 8) == "REAL" &
          substr(fichiers, 14, 15) == zone &
          substr(fichiers, 17, 18) == month
      ]
      
      donnees <- data.table(
        zone_xy_df,
        round(read_parquet(file.path(dossier, fichier))[, .(day)] / 1000 * jour)
      )
      
      raster <- terra::rast(donnees, type = "xyz")
      terra::crs(raster) <- "EPSG:3035"
      
      terra::writeRaster(
        raster,
        file.path(temp_dir, paste0(type, "_REAL_zone", zone, "_", month, ".tif")),
        overwrite = TRUE,
        datatype = "INT2S"
      )
    }
  }
  
  for (type in c("GHI", "GTI")) {
    
    res <- if (type == "GHI") 250 else 90
    val <- if (type == "GHI") 15 else 3
    
    message("   Merge ", type, " ", month)
    
    temp_dir <- if (type == "GHI") temp_GHI_dir else temp_GTI_dir
    
    fichiers <- file.path(
      temp_dir,
      paste0(type, "_REAL_zone", zones, "_", month, ".tif")
    )
    
    raster <- do.call(
      terra::merge,
      lapply(fichiers, terra::rast)
    )
    
    # Première résolution : 250 m + lissage
    cible <- terra::rast(
      ext = terra::ext(raster),
      resolution = res,
      crs = terra::crs(raster)
    )
    
    raster <- terra::resample(raster, cible, method = "bilinear")
    raster <- terra::focal(
      raster, w = matrix(1, val, val),
      fun = mean, na.rm = TRUE
    )
    #raster <- round(raster)
    
    # Seconde résolution : 90 m + lissage
    cible <- terra::rast(
      ext = terra::ext(raster),
      resolution = 90,
      crs = terra::crs(raster)
    )
    
    raster <- terra::resample(raster, cible, method = "bilinear")
    raster <- terra::focal(
      raster, w = matrix(1, val, val),
      fun = mean, na.rm = TRUE
    )
    raster <- round(raster)
    
    # Projection WGS84, alignement et masque
    raster <- terra::project(raster, "EPSG:4326", method = "near")
    raster <- terra::resample(raster, DEM_wgs, method = "near")
    raster <- terra::mask(raster, DEM_wgs)
    
    # Classification par seuils
    classification <- classify(
      raster,
      rcl = matrix(c(
           0, 20, 1,
          20, 40, 2,
          40, 60, 3,
          60, 80, 4,
         80, 100, 5,
        100, 120, 6,
        120, 140, 7,
        140, 160, 8,
        160, 180, 9,
        180, 200, 10,
        200, 220, 11,
        220, 240, 12,
        240, 260, 13
      ), ncol = 3, byrow = TRUE),
      right = FALSE
    )
    
    # Export
    raster_path <- file.path(
      "C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data",
      paste0(type, "_REAL_WGS84_", month, ".tif")
    )
    terra::writeRaster(
      classification, raster_path,
      overwrite = TRUE,
      datatype = "INT2S"
    )
    rm(raster, cible, fichiers, raster_path)
    gc()
    
  }
} 
