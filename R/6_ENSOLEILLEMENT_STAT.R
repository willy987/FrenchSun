library(sf)
library(raster)
library(terra)
library(data.table)
library(arrow)

setwd('C:/Users/William/Documents/IRRADIANCE/DATA/')

months <- sprintf('%02d', 1:12) # 1:12
ensol_list <- list.files(path = 'SATELLITE/COPERNICUS_S5P_OFFL_L3_CLOUD/')
dep_shp <- st_read('EMPRISE/DEPARTEMENT/DEPARTEMENT_ETRS89.shp')
com_shp <- st_read('EMPRISE/COMMUNE/COMMUNE_ETRS89.shp')
ensol_table_dep_list <- list.files(path = 'SOLAR_DATA/DEPARTEMENT/')[grep('ENSOLEILLEMENT', list.files(path = 'SOLAR_DATA/DEPARTEMENT/'))]
ensol_table_com_list <- list.files(path = 'SOLAR_DATA/COMMUNE/')[grep('ENSOLEILLEMENT', list.files(path = 'SOLAR_DATA/COMMUNE/'))]
DEM <- terra::rast("DEM/DEM_ID_FR_ETRS89.tif")[[3]]
DEM <- terra::project(DEM, "EPSG:4326", method = "near")

for (month in months) {

  ensol_files <- ensol_list[substr(ensol_list, 26, 27) == month]
  raster_list <- list()
  
  # Table département, suppression des 4 dernières colonnes
  ensol_table_dep <- read_parquet(
    file.path(
      'SOLAR_DATA/DEPARTEMENT/',
      ensol_table_dep_list[grep(month, ensol_table_dep_list)]
    )
  )
  ensol_table_dep <- ensol_table_dep[, -( (ncol(ensol_table_dep) - 3):ncol(ensol_table_dep) )]
  
  # Table commune, suppression des 4 dernières colonnes
  ensol_table_com <- read_parquet(
    file.path(
      'SOLAR_DATA/COMMUNE/',
      ensol_table_com_list[grep(month, ensol_table_com_list)]
    )
  )
  ensol_table_com <- ensol_table_com[, -( (ncol(ensol_table_com) - 3):ncol(ensol_table_com) )]
  
  for (file in ensol_files) {
    
    col_mean <- paste0('ensol_', substr(file, 26, 27), '_', substr(file, 22, 25))
    raster <- terra::rast(file.path('SATELLITE/COPERNICUS_S5P_OFFL_L3_CLOUD/', file))[[3]]
    raster_list[[length(raster_list) + 1]] <- raster
    
    # STATS MENSUELLE PAR COMMUNE
    for (com in com_shp$code_insee){
      message('commune ', com)
      com_data <- com_shp[com_shp$code_insee == com, ]
      com_data <- crop(raster, com_data)
      com_data <- as.data.frame(as.points(com_data, values = TRUE))
      com_data <- data.table(100 - com_data)
      com_data <- colMeans(com_data[, .SD], na.rm = TRUE)
      ensol_table_com[code_insee == com, (col_mean) := round(com_data, digits = 1)]
    }
    # STATS MENSUELLE PAR DEPARTEMENT
    for (dep in dep_shp$code_insee){
      message('département ', dep)
      dep_data <- dep_shp[dep_shp$code_insee == dep, ]
      dep_data <- crop(raster, dep_data)
      dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
      dep_data <- data.table(100 - dep_data)
      dep_data <- colMeans(dep_data[, .SD], na.rm = TRUE)
      ensol_table_dep[code_insee == dep, (col_mean) := round(dep_data, digits = 1)]
    }
  }
  
  # STACK RASTER + MOYENNE + TENDANCE TOTALE + EXPORT
  raster_stack <- terra::rast(raster_list)
  raster_mean <- terra::app(raster_stack, fun = mean, na.rm = TRUE)
  raster_mean <- round(100 - raster_mean, digits = 0)
  raster_mean_wgs <- terra::project(raster_mean, "EPSG:4326", method = "near")
  raster_aligned <- terra::resample(raster_mean_wgs, DEM, method = "near")
  raster_smooth <- terra::focal(raster_aligned, w = matrix(1, 51, 51), fun = mean, na.rm = TRUE)
  raster_mask <- terra::mask(raster_smooth, DEM)
  raster_mean_path <- paste0('C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/ENSOLEILLEMENT_', month, '_WGS84.tif')
  terra::writeRaster(raster_mask, raster_mean_path, overwrite = TRUE, datatype = 'INT2S')
  rm(raster_stack,raster_mean,raster_aligned,raster_smooth,raster_mask,raster_mean_wgs,raster_mean_path)
  
  # STAT GLOBALE MENSUELLE
  tables <- c('ensol_table_com', 'ensol_table_dep')
  cols <- names(ensol_table_dep)[substr(names(ensol_table_dep), 7, 8) == month]
  annees <- as.numeric(substr(cols, 10, 13))
  col_mean <- paste0('ensol_', month, '_mean')
  col_ecart <- paste0('ensol_', month, '_ecty')
  col_tendance_an <- paste0('ensol_', month, '_tdan')
  col_tendance_tot <- paste0('ensol_', month, '_tdto')
  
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
  write_parquet(ensol_table_com, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/ENSOLEILLEMENT_COM_', month, '.parquet'))
  write_parquet(ensol_table_dep, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/ENSOLEILLEMENT_DEP_', month, '.parquet'))
}
