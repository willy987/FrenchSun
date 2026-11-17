# ============================================================
# Packages
# ============================================================

library(sf)
library(arrow)
library(raster)
library(data.table)
library(terra)

# ============================================================
# Variables
# ============================================================

setwd("C:/Users/William/Documents/IRRADIANCE/DATA/")

CRS_ETRS89 <- CRS("+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs")
zones <- sprintf("%02d", 0:64)
months <- sprintf("%02d", 1:12)

# ============================================================
# Répertoire temporaire pour les rasters
# ============================================================

temp_raster_dir <- file.path(tempdir(), "IRRADIANCE_RASTERS")
temp_GHI_dir <- file.path(temp_raster_dir, "GHI")
temp_GTI_dir <- file.path(temp_raster_dir, "GTI")
dir.create(temp_GHI_dir, recursive = TRUE, showWarnings = FALSE)
dir.create(temp_GTI_dir, recursive = TRUE, showWarnings = FALSE)

# ============================================================
# Données
# ============================================================

DNIs <- list.files(path = "SOLAR_DATA/2_MONTH/DIR/DNI")
BHIs <- list.files(path = "SOLAR_DATA/2_MONTH/DIR/BHI")
DHIs <- list.files(path = "SOLAR_DATA/2_MONTH/DIF/DHI")
DNIs_SHADE <- list.files(path = "SOLAR_DATA/2_MONTH/DIR/DNI_SHADE")
DNIs_HSH_SHADE <- list.files(path = "SOLAR_DATA/2_MONTH/DIR/DNI_HSH_SHADE")
DEM <- raster("DEM/DEM_FR_90m_ETRS89.tif")
zones_shp <- st_read("EMPRISE/ZONE/ZONE_FR_ETRS89.shp")
cloud_list <- list.files(path = "SATELLITE/COPERNICUS_S5P_OFFL_L3_CLOUD/", pattern = "^COPERNICUS_S5P_CLOUD_.*\\.tif$")
deps_shp <- st_read('EMPRISE/DEPARTEMENT/DEPARTEMENT_ETRS89.shp')
coms_shp <- st_read('EMPRISE/COMMUNE/COMMUNE_ETRS89.shp')

# ============================================================
# Calcul des moyennes mensuelles
# ============================================================

for (month in months) {
  
  message("Mois ", month)
  
  # ==========================================================
  # CLOUD mean depuis 2018
  # ==========================================================
  
  cloud_files <- cloud_list[substr(cloud_list, 26, 27) == month]
  if (length(cloud_files) == 0) stop("Aucun fichier CLOUD trouvé pour le mois ", month)
  CDF_stack <- stack()
  CGF_stack <- stack()
  for (cloud_file in cloud_files) {
    cloud <- stack(file.path("SATELLITE/COPERNICUS_S5P_OFFL_L3_CLOUD/", cloud_file))
    CDF_stack <- addLayer(CDF_stack, cloud[[1]])
    CGF_stack <- addLayer(CGF_stack, cloud[[2]])
  }
  CDF_mean <- calc(CDF_stack, mean, na.rm = TRUE)
  CGF_mean <- calc(CGF_stack, mean, na.rm = TRUE)
  cloud_mean <- stack(CDF_mean, CGF_mean)
  names(cloud_mean) <- c("CDF", "CGF")
  
  rm(cloud, cloud_file, cloud_files, CDF_stack, CGF_stack, CDF_mean, CGF_mean)
  gc()
  
  # ==========================================================
  # Computing par zone
  # ==========================================================
  
  for (zone in zones) {
    
    message(" Zone ", zone)
    
    # ========================================================
    # Extraction de la zone
    # ========================================================
    
    zone_shp <- zones_shp[zones_shp$id == as.numeric(zone), ]
    zone_rast <- crop(DEM, zone_shp)
    zone_rast_df <- data.frame(rasterToPoints(zone_rast, spatial = FALSE))
    spdf <- SpatialPointsDataFrame(zone_rast_df[, 1:2], zone_rast_df[, 1:2])
    projection(spdf) <- CRS_ETRS89
    zone_xy_df <- zone_rast_df[, 1:2]
    
    rm(zone_shp, zone_rast, zone_rast_df)
    
    # ========================================================
    # Extract CLOUD
    # ========================================================
    
    cloud_values <- raster::extract(cloud_mean, spdf, method = "simple")
    df_data <- data.table(CDF = cloud_values[, 1], CGF = cloud_values[, 2])
    
    rm(cloud_values, spdf)
    
    # ========================================================
    # BHI REAL
    # ========================================================
    
    message("  BHI")
    
    BHI_CLEAR_file <- BHIs[substr(BHIs, 15, 16) == zone & substr(BHIs, 18, 19) == month]
    if (length(BHI_CLEAR_file) != 1) stop("Fichier BHI introuvable ou non unique : zone ", zone, " mois ", month)
    BHI_CLEAR <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIR/BHI", BHI_CLEAR_file)))[, .(day)]
    BHI_REAL <- data.table(day = round(BHI_CLEAR$day * df_data$CDF))
    BHI_REAL[day <= 0, day := NA_real_]
    write_parquet(BHI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/BHI/BHI_REAL_ZONE", zone, "_", month, ".parquet"))
    
    rm(BHI_CLEAR_file)
    
    # ========================================================
    # DHI REAL
    # ========================================================
    
    message("  DHI")
    
    DHI_CLEAR_file <- DHIs[substr(DHIs, 15, 16) == zone & substr(DHIs, 18, 19) == month]
    if (length(DHI_CLEAR_file) != 1) stop("Fichier DHI introuvable ou non unique : zone ", zone, " mois ", month)
    DHI_CLEAR <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIF/DHI", DHI_CLEAR_file)))[, .(day)]
    DHI_REAL <- data.table(day = round((DHI_CLEAR$day + BHI_CLEAR$day) * df_data$CGF - BHI_CLEAR$day * df_data$CDF))
    DHI_REAL[day <= 0, day := NA_real_]
    write_parquet(DHI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIF/DHI/DHI_REAL_ZONE", zone, "_", month, ".parquet"))
    
    rm(DHI_CLEAR_file, DHI_CLEAR, BHI_CLEAR)
    
    # ========================================================
    # GHI REAL
    # ========================================================
    
    message("  GHI")
    
    GHI_REAL <- data.table(day = BHI_REAL$day + DHI_REAL$day)
    GHI_REAL[day <= 0, day := NA_real_]
    write_parquet(GHI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/GLO/GHI/GHI_REAL_ZONE", zone, "_", month, ".parquet"))
    
    # ========================================================
    # Conversion GHI en Raster temporaire
    # ========================================================
    
    GHI_df <- data.frame(zone_xy_df, GHI_REAL)
    GHI_raster <- terra::rast(GHI_df, type = "xyz")
    terra::crs(GHI_raster) <- CRS_ETRS89@projargs
    temp_GHI_file <- file.path(temp_GHI_dir, paste0("GHI_REAL_zone", zone, "_", month, ".tif"))
    terra::writeRaster(GHI_raster, temp_GHI_file, overwrite = TRUE, datatype = "FLT4S")
    if (!file.exists(temp_GHI_file)) stop("Le raster GHI temporaire n’a pas été créé : ", temp_GHI_file)
    
    rm(GHI_df, GHI_raster, GHI_REAL, BHI_REAL, temp_GHI_file)
    
    # ========================================================
    # DNI REAL
    # ========================================================
    
    message("  DNI")
    
    DNI_CLEAR_file <- DNIs[substr(DNIs, 15, 16) == zone & substr(DNIs, 18, 19) == month]
    if (length(DNI_CLEAR_file) != 1) stop("Fichier DNI introuvable ou non unique : zone ", zone, " mois ", month)
    DNI_CLEAR <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIR/DNI", DNI_CLEAR_file)))[, .(day)]
    DNI_REAL <- data.table(day = round(DNI_CLEAR$day * df_data$CDF))
    DNI_REAL[day <= 0, day := NA_real_]
    write_parquet(DNI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/DNI/DNI_REAL_ZONE", zone, "_", month, ".parquet"))
    
    rm(DNI_CLEAR_file, DNI_CLEAR, DNI_REAL)
    
    # ========================================================
    # DNI SHADE REAL
    # ========================================================
    
    message("  DNI_SHADE")
    
    DNI_CLEAR_SHADE_file <- DNIs_SHADE[substr(DNIs_SHADE, 21, 22) == zone & substr(DNIs_SHADE, 24, 25) == month]
    if (length(DNI_CLEAR_SHADE_file) != 1) stop("Fichier DNI_SHADE introuvable ou non unique : zone ", zone, " mois ", month)
    DNI_CLEAR_SHADE <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIR/DNI_SHADE", DNI_CLEAR_SHADE_file)))[, .(day)]
    DNI_REAL_SHADE <- data.table(day = round(DNI_CLEAR_SHADE$day * df_data$CDF))
    DNI_REAL_SHADE[day <= 0, day := NA_real_]
    write_parquet(DNI_REAL_SHADE, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/DNI_SHADE/DNI_REAL_SHADE_ZONE", zone, "_", month, ".parquet"))
    
    rm(DNI_CLEAR_SHADE_file, DNI_CLEAR_SHADE, DNI_REAL_SHADE)
    
    # ========================================================
    # DNI HSH SHADE REAL
    # ========================================================
    
    message("  DNI_HSH_SHADE")
    
    DNI_CLEAR_HSH_SHADE_file <- DNIs_HSH_SHADE[substr(DNIs_HSH_SHADE, 25, 26) == zone & substr(DNIs_HSH_SHADE, 28, 29) == month]
    if (length(DNI_CLEAR_HSH_SHADE_file) != 1) stop("Fichier DNI_HSH_SHADE introuvable ou non unique : zone ", zone, " mois ", month)
    DNI_CLEAR_HSH_SHADE <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIR/DNI_HSH_SHADE", DNI_CLEAR_HSH_SHADE_file)))[, .(day)]
    DNI_REAL_HSH_SHADE <- data.table(day = round(DNI_CLEAR_HSH_SHADE$day * df_data$CDF))
    DNI_REAL_HSH_SHADE[day <= 0, day := NA_real_]
    write_parquet(DNI_REAL_HSH_SHADE, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/DIR/DNI_HSH_SHADE/DNI_REAL_HSH_SHADE_ZONE", zone, "_", month, ".parquet"))
    
    rm(DNI_CLEAR_HSH_SHADE_file, DNI_CLEAR_HSH_SHADE)
    
    # ========================================================
    # GTI REAL
    # ========================================================
    
    message("  GTI")
    
    GTI_REAL <- data.table(day = DNI_REAL_HSH_SHADE$day + DHI_REAL$day)
    GTI_REAL[day <= 0, day := NA_real_]
    write_parquet(GTI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/2_MONTH/GLO/GTI/GTI_REAL_ZONE", zone, "_", month, ".parquet"))
    
    rm(DNI_REAL_HSH_SHADE, DHI_REAL)
    
    # ========================================================
    # Conversion GTI en Raster temporaire
    # ========================================================
    
    GTI_df <- data.frame(zone_xy_df, GTI_REAL)
    GTI_raster <- terra::rast(GTI_df, type = "xyz")
    terra::crs(GTI_raster) <- CRS_ETRS89@projargs
    temp_GTI_file <- file.path(temp_GTI_dir, paste0("GTI_REAL_zone", zone, "_", month, ".tif"))
    terra::writeRaster(GTI_raster, temp_GTI_file, overwrite = TRUE, datatype = "FLT4S")
    if (!file.exists(temp_GTI_file)) stop("Le raster GTI temporaire n’a pas été créé : ", temp_GTI_file)
    
    rm(GTI_df, GTI_raster, GTI_REAL, temp_GTI_file)
    
    # ========================================================
    # Nettoyage de la zone
    # ========================================================
    
    rm(zone_xy_df, df_data)
  }
  
  # ==========================================================
  # Merge GHI REAL
  # ==========================================================
  
  message("   Merge GHI")
  
  GHI_files <- file.path(temp_GHI_dir, paste0("GHI_REAL_zone", zones, "_", month, ".tif"))
  GHI_files_manquants <- GHI_files[!file.exists(GHI_files)]
  if (length(GHI_files_manquants) > 0) {
    print(GHI_files_manquants)
    stop("Un ou plusieurs rasters GHI temporaires sont manquants pour le mois ", month)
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
  output_GHI_WGS84 <- paste0("C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/GHI_REAL_", month, "_WGS84.tif")
  GHI_MERGE_WGS84 <- terra::project(GHI_MERGE, "EPSG:4326", method = "near")
  GHI_MERGE_WGS84 <- terra::ifel(GHI_MERGE_WGS84 <= 0, NA, GHI_MERGE_WGS84)
  terra::writeRaster(GHI_MERGE_WGS84, output_GHI_WGS84, overwrite = TRUE, datatype = "INT2U")
  
  # STATS MENSUELLE PAR DEPARTEMENT
  deps_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GHI_REAL_DEP.parquet')))
  for (dep in deps_shp$code_insee){
    print(paste('Departement', dep))
    dep_data <- deps_shp[deps_shp$code_insee == dep, ]
    dep_data <- crop(GHI_MERGE, dep_data)
    dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
    dep_data <- data.table(dep_data)
    dep_data <- floor(colMeans(dep_data[, .SD], na.rm = FALSE))
    deps_list[code_insee == dep, (month) := dep_data]
  }
  write_parquet(deps_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GHI_REAL_DEP.parquet'))
  
  # STATS MENSUELLE PAR COMMUNE
  coms_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GHI_REAL_COM.parquet')))
  for (com in coms_shp$code_insee){
    print(paste('Commune', com))
    com_data <- coms_shp[coms_shp$code_insee == com, ]
    com_data <- crop(GHI_MERGE, com_data)
    com_data <- as.data.frame(as.points(com_data, values = TRUE))
    com_data <- data.table(com_data)
    com_data <- floor(colMeans(com_data[, .SD], na.rm = FALSE))
    coms_list[code_insee == com, (month) := com_data]
  }
  write_parquet(coms_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GHI_REAL_COM.parquet'))
  
  unlink(GHI_files)
  rm(GHI_files_manquants, GHI_rasters, GHI_MERGE, GHI_MERGE_WGS84, output_GHI_WGS84, GHI_files, dep_data, deps_list, com_data, coms_list)
  gc()
  
  # ==========================================================
  # Merge GTI REAL
  # ==========================================================
  
  message("   Merge GTI")
  
  GTI_files <- file.path(temp_GTI_dir, paste0("GTI_REAL_zone", zones, "_", month, ".tif"))
  GTI_files_manquants <- GTI_files[!file.exists(GTI_files)]
  if (length(GTI_files_manquants) > 0) {
    print(GTI_files_manquants)
    stop("Un ou plusieurs rasters GTI temporaires sont manquants pour le mois ", month)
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
  output_GTI_WGS84 <- paste0("C:/Users/William/Documents/IRRADIANCE/DATA/GEOSERVER/data/GTI_REAL_", month, "_WGS84.tif")
  GTI_MERGE_WGS84 <- terra::project(GTI_MERGE, "EPSG:4326", method = "near")
  GTI_MERGE_WGS84 <- terra::ifel(GTI_MERGE_WGS84 <= 0, NA, GTI_MERGE_WGS84)
  terra::writeRaster(GTI_MERGE_WGS84, output_GTI_WGS84, overwrite = TRUE, datatype = "INT2U")
  
  # STATS MENSUELLE PAR DEPARTEMENT
  deps_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GTI_REAL_DEP.parquet')))
  for (dep in deps_shp$code_insee){
    print(paste('Departement', dep))
    dep_data <- deps_shp[deps_shp$code_insee == dep, ]
    dep_data <- crop(GTI_MERGE, dep_data)
    dep_data <- as.data.frame(as.points(dep_data, values = TRUE))
    dep_data <- data.table(dep_data)
    dep_data <- floor(colMeans(dep_data[, .SD], na.rm = FALSE))
    deps_list[code_insee == dep, (month) := dep_data]
  }
  write_parquet(deps_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/DEPARTEMENT/GTI_REAL_DEP.parquet'))
  
  # STATS MENSUELLE PAR COMMUNE
  coms_list <- data.table(read_parquet(paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GTI_REAL_COM.parquet')))
  for (com in coms_shp$code_insee){
    print(paste('Commune', com))
    com_data <- coms_shp[coms_shp$code_insee == com, ]
    com_data <- crop(GTI_MERGE, com_data)
    com_data <- as.data.frame(as.points(com_data, values = TRUE))
    com_data <- data.table(com_data)
    com_data <- floor(colMeans(com_data[, .SD], na.rm = FALSE))
    coms_list[code_insee == com, (month) := com_data]
  }
  write_parquet(coms_list, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/COMMUNE/GTI_REAL_COM.parquet'))
  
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
