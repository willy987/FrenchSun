library(sf)
library(raster)
library(terra)
library(data.table)
library(arrow)

setwd('C:/Users/William/Documents/IRRADIANCE/DATA/')

months <- sprintf('%02d', 1:12) # 1:12
temp_list <- list.files(path = 'SATELLITE/ECMWF_ERA5_TEMPERATURE/')
DEM <- terra::rast("DEM/DEM_ID_FR_ETRS89.tif")[[3]]
DEM <- terra::project(DEM, "EPSG:4326", method = "near")

for (month in months) {
  message(month)
  temp_files <- temp_list[substr(temp_list, 41, 42) == month]
  raster_list <- list()

  for (file in temp_files) {
    
    col_mean <- paste0('temp_', substr(file, 41, 42), '_', substr(file, 37, 40))
    raster <- terra::rast(file.path('SATELLITE/ECMWF_ERA5_TEMPERATURE/', file))
    raster_list[[length(raster_list) + 1]] <- raster
  }

  # STACK RASTER + MOYENNE + TENDANCE TOTALE + EXPORT
  raster_stack <- terra::rast(raster_list)
  raster_mean <- terra::app(raster_stack, fun = mean, na.rm = TRUE)
  raster_mean <- round(raster_mean - 273.15, digits = 0)
  # Première amélioration 250m résolution + smooth
  raster_target <- terra::rast(ext = terra::ext(raster_mean), resolution = 250, crs = terra::crs(raster_mean))
  raster_mean <- terra::resample(raster_mean, raster_target, method = "bilinear")
  raster_mean <- terra::focal(raster_mean, w = matrix(1, 15, 15), fun = mean, na.rm = TRUE)
  # Arrondir les moyennes à l'entier pour meilleur rendu
  raster_mean <- round(raster_mean, digits = 0)
  # Seconde amélioration 90m résolution + smooth
  raster_target <- terra::rast(ext = terra::ext(raster_mean), resolution = 90, crs = terra::crs(raster_mean))
  raster_mean <- terra::resample(raster_mean, raster_target, method = "bilinear")
  raster_mean <- terra::focal(raster_mean, w = matrix(1, 15, 15), fun = mean, na.rm = TRUE)
  # Arrondir les moyennes à l'entier pour meilleur rendu
  raster_mean <- round(raster_mean, digits = 0)
  # Reprojection en WGS84
  raster_mean_wgs <- terra::project(raster_mean, "EPSG:4326", method = "near")
  raster_aligned <- terra::resample(raster_mean_wgs, DEM, method = "near")
  raster_mask <- terra::mask(raster_aligned, DEM)
  raster_mean_path <- 
    paste0('C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/TEMPERATURE_', month, '_WGS84.tif')
  terra::writeRaster(raster_mask, raster_mean_path, overwrite = TRUE, datatype = 'INT2S')
  rm(raster_stack,raster_mean,raster_aligned,raster_mask,raster_mean_wgs,raster_mean_path)
}
