library(sf)
library(arrow)
library(raster)
library(data.table)
library(terra)
library(dplyr)

setwd('C:/Users/William/Documents/IRRADIANCE/DATA/')

months <- sprintf('%02d', 1:12) # 1:12
temp_list <- list.files(path = 'SATELLITE/ECMWF_ERA5_TEMPERATURE/')
dep_shp <- st_read('EMPRISE/DEPARTEMENT/DEPARTEMENT_ETRS89.shp')
dep_pt <- st_read('EMPRISE/DEPARTEMENT/DEPARTEMENT_P_WGS84.shp')
com_shp <- st_read('EMPRISE/COMMUNE/COMMUNE_ETRS89.shp')
com_pt <- st_read('EMPRISE/COMMUNE/COMMUNE_P_WGS84.shp')
temp_table_dep_list <- list.files(path = 'SOLAR_DATA/DEPARTEMENT/')[grep('TEMPERATURE', list.files(path = 'SOLAR_DATA/DEPARTEMENT/'))]
temp_table_com_list <- list.files(path = 'SOLAR_DATA/COMMUNE/')[grep('TEMPERATURE', list.files(path = 'SOLAR_DATA/COMMUNE/'))]
DEM <- terra::rast("DEM/DEM_ID_FR_ETRS89.tif")[[3]]
DEM <- terra::project(DEM, "EPSG:4326", method = "near")

for (month in months) {
  
  temp_files <- temp_list[substr(temp_list, 41, 42) == month]
  raster_list <- list()
  
  # Table département, suppression des 4 dernières colonnes
  temp_table_dep <- read_parquet(
    file.path(
      'SOLAR_DATA/DEPARTEMENT/',
      temp_table_dep_list[grep(month, temp_table_dep_list)]
    )
  )
  temp_table_dep <- temp_table_dep[, -( (ncol(temp_table_dep) - 3):ncol(temp_table_dep) )]
  
  # Table commune, suppression des 4 dernières colonnes
  temp_table_com <- read_parquet(
    file.path(
      'SOLAR_DATA/COMMUNE/',
      temp_table_com_list[grep(month, temp_table_com_list)]
    )
  )
  temp_table_com <- temp_table_com[, -( (ncol(temp_table_com) - 3):ncol(temp_table_com) )]
  
  for (file in temp_files) {
    
    col_mean <- paste0('temp_', substr(file, 41, 42), '_', substr(file, 37, 40))
    raster <- terra::rast(file.path('SATELLITE/ECMWF_ERA5_TEMPERATURE/', file))
    raster_list[length(raster_list) + 1] <- raster
    
    # STATS MENSUELLE PAR COMMUNE
    for (com in com_shp$code_insee){
      message('commune ', com)
      com_data <- com_shp[com_shp$code_insee == com, ]
      com_data <- crop(raster, com_data)
      com_data <- as.data.frame(as.points(com_data, values = TRUE))
      com_data <- data.table(com_data)
      com_data <- colMeans(com_data[, .SD], na.rm = TRUE) - 273.15
      temp_table_com[code_insee == com, (col_mean) := round(com_data, digits = 1)]
    }
    # STATS MENSUELLE PAR DEPARTEMENT
    for (dep in dep_shp$code_insee){
      message('département ', dep)
      dep_data <- dep_shp[dep_shp$code_insee == dep, ]
      dep_data <- crop(raster, dep_data)
      dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
      dep_data <- data.table(dep_data)
      dep_data <- colMeans(dep_data[, .SD], na.rm = TRUE) - 273.15
      temp_table_dep[code_insee == dep, (col_mean) := round(dep_data, digits = 1)]
    }
  }
  
  # STAT GLOBALE MENSUELLE
  tables <- c('temp_table_com', 'temp_table_dep')
  cols <- names(temp_table_dep)[substr(names(temp_table_dep), 6, 7) == month]
  annees <- as.numeric(substr(cols, 9, 12))
  col_mean <- paste0('temp_', month, '_mean')
  col_ecart <- paste0('temp_', month, '_ecty')
  col_tendance_an <- paste0('temp_', month, '_tdan')
  col_tendance_tot <- paste0('temp_', month, '_tdto')
  
  for (nom in tables) {
    table <- get(nom)
    # Moyenne mensuelle totale
    table[, (col_mean) := round(rowMeans(.SD, na.rm = TRUE), 1), .SDcols = cols]
    # Ecart type
    table[, (col_ecart) := round(apply(.SD, 1, sd, na.rm = TRUE), 1), .SDcols = cols]
    # Tendance linéaire annuelle
    table[, (col_tendance_an) := {
      y <- as.numeric(unlist(.SD[1]))
      ok <- !is.na(y)
      if (sum(ok) >= 2) {round(unname(coef(lm(y[ok] ~ annees[ok]))[2]), 2)} else {NA_real_}
    }, by = seq_len(nrow(table)), .SDcols = cols]
    # Tendance linéaire totale
    table[, (col_tendance_tot) := round(get(col_tendance_an) * (max(annees) - min(annees)), 2)]
    # Mise à jour de la table d'origine
    assign(nom, table, envir = .GlobalEnv)
  }
  write_parquet(temp_table_com, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/TEMPERATURE_COM_', month, '.parquet'))
  write_parquet(temp_table_dep, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/TEMPERATURE_DEP_', month, '.parquet'))
  
  # STAT SHAPEFILE TABLE ATTRIBUTAIRE 
  com_pt_table <- com_pt %>%
    left_join(
      temp_table_com %>%
        dplyr::select(code_insee, mean = paste0('temp_', month, '_mean')),
      by = "code_insee"
    )
  dep_pt_table <- dep_pt %>%
    left_join(
      temp_table_dep %>%
        dplyr::select(code_insee, mean = paste0('temp_', month, '_mean')),
      by = "code_insee"
    )
  pt_fusion <- bind_rows(dep_pt_table, com_pt_table) %>%
    dplyr::mutate(mean = round(mean, 1))
  pt_fusion <- pt_fusion |> dplyr::select(nom, affichage, mean)
  sf::st_write(
    pt_fusion, 
    paste0('C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/TEMPERATURE_LABEL_', month, '.shp'), 
    delete_layer = TRUE,
    layer_options = "ENCODING=UTF-8"
  )
  
  # ============================================================
  # RASTERISER TEMPERATURE
  # ============================================================
  
  # RASTERISER: Stack + moyenne + interpolation +classification
  # Première amélioration résolution à 250m + lissage
  # Seconde amélioration résolution à 90m + lissage
  # Arrondir les moyennes à l'entier pour meilleur rendu
  # Projection en WGS84
  raster_stack <- terra::rast(raster_list)
  raster_mean <- terra::app(raster_stack, fun = mean, na.rm = TRUE)
  raster_mean <- round(raster_mean - 273.15, digits = 0)
  raster_target <- terra::rast(ext = terra::ext(raster_mean), resolution = 250, crs = terra::crs(raster_mean))
  raster_mean <- terra::resample(raster_mean, raster_target, method = "bilinear")
  raster_mean <- terra::focal(raster_mean, w = matrix(1, 15, 15), fun = mean, na.rm = TRUE)
  raster_mean <- round(raster_mean, digits = 0)
  raster_target <- terra::rast(ext = terra::ext(raster_mean), resolution = 90, crs = terra::crs(raster_mean))
  raster_mean <- terra::resample(raster_mean, raster_target, method = "bilinear")
  raster_mean <- terra::focal(raster_mean, w = matrix(1, 15, 15), fun = mean, na.rm = TRUE)
  raster_mean <- round(raster_mean, digits = 0)
  raster_mean_wgs <- terra::project(raster_mean, "EPSG:4326", method = "near")
  raster_aligned <- terra::resample(raster_mean_wgs, DEM, method = "near")
  raster_mask <- terra::mask(raster_aligned, DEM)
  raster_mean_path <- paste0('C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/TEMPERATURE_WGS84_', month, '.tif')
  terra::writeRaster(classification, raster_mean_path, overwrite = TRUE, datatype = 'INT2S')
  rm(raster_stack,raster_mean,raster_aligned,raster_mask,raster_mean_wgs,raster_mean_path)
}
