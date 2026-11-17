# ============================================================
# Packages
# ============================================================

library(sf)
library(raster)
library(arrow)
library(data.table)

# ============================================================
# Variables
# ============================================================

setwd("C:/Users/William/Documents/IRRADIANCE/DATA/")
CRS_ETRS89 <- "+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs"
zones <- sprintf("%02d", 0:64)
years <- c(2026)
months <- sprintf("%02d", 1:8)

# ============================================================
# Données
# ============================================================

DEM <- raster("DEM/DEM_ID_FR_ETRS89.tif")
zones_shp <- st_read("EMPRISE/ZONE/ZONE_FR_ETRS89.shp")
DNIs <- list.files(path = "SOLAR_DATA/2_MONTH/DIR/DNI")
BHIs <- list.files(path = "SOLAR_DATA/2_MONTH/DIR/BHI")
DHIs <- list.files(path = "SOLAR_DATA/2_MONTH/DIF/DHI")
cloud_files <- list.files(path = "SATELLITE/COPERNICUS_S5P_OFFL_L3_CLOUD/", pattern = "COPERNICUS_S5P_CLOUD_.*\\.tif$")

# ============================================================
# Boucle sur les zones
# ============================================================

for (zone in zones) {
  
  message("Zone ", zone)
  
  # ==========================================================
  # Extraction de la zone
  # ==========================================================
  
  zone_shp <- zones_shp[zones_shp$id == as.numeric(zone), ]
  zone_rast <- crop(DEM, zone_shp)
  zone_rast_df <- as.data.frame(rasterToPoints(zone_rast, spatial = FALSE))
  spdf <- SpatialPointsDataFrame(zone_rast_df[, 1:2], zone_rast_df[, 1:2])
  projection(spdf) <- CRS_ETRS89
  
  rm(zone_shp, zone_rast)
  
  # ==========================================================
  # Table principale
  # ==========================================================
  
  dataframe <- data.table(height = zone_rast_df[, 3])
  
  rm(zone_rast_df)
  
  # ==========================================================
  # Boucle sur les années
  # ==========================================================
  
  for (year in years) {
    
    # ========================================================
    # Boucle sur les mois
    # ========================================================
    
    for (month in months) {
      
      message("  Année ", year, " - mois ", month)
      
      # ======================================================
      # Recherche et contrôle des fichiers
      # ======================================================
      
      cloud_name <- grep(paste0(year, month), cloud_files, value = TRUE)
      DNI_name <- DNIs[substr(DNIs, 15, 16) == zone & substr(DNIs, 18, 19) == month]
      BHI_name <- BHIs[substr(BHIs, 15, 16) == zone & substr(BHIs, 18, 19) == month]
      DHI_name <- DHIs[substr(DHIs, 15, 16) == zone & substr(DHIs, 18, 19) == month]
      
      if (length(cloud_name) != 1) {
        warning("Fichier CLOUD introuvable ou non unique : ", year, month)
        next
      }
      
      if (length(DNI_name) != 1) {
        warning("Fichier DNI introuvable ou non unique : zone ", zone, " mois ", month)
        next
      }
      
      if (length(BHI_name) != 1) {
        warning("Fichier BHI introuvable ou non unique : zone ", zone, " mois ", month)
        next
      }
      
      if (length(DHI_name) != 1) {
        warning("Fichier DHI introuvable ou non unique : zone ", zone, " mois ", month)
        next
      }
      
      # ======================================================
      # Table de copie
      # ======================================================
      
      df_data <- copy(dataframe)
      
      # ======================================================
      # CLOUD
      # ======================================================
      
      cloud_file <- stack(file.path("SATELLITE/COPERNICUS_S5P_OFFL_L3_CLOUD/", cloud_name))
      cloud_values <- raster::extract(cloud_file, spdf, method = "simple")
      
      df_data[, CDF := cloud_values[, 1]]
      df_data[, CGF := cloud_values[, 2]]
      df_data[, CFP := round(cloud_values[, 3], digits = 2)]
      
      rm(cloud_name, cloud_file, cloud_values)
      
      # ======================================================
      # DNI REAL
      # ======================================================
      
      message("  DNI")
      
      DNI_CLEAR <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIR/DNI", DNI_name)))[, .(day)]
      DNI_REAL <- data.table(day = round(DNI_CLEAR$day * df_data$CDF))
      DNI_REAL[day <= 0, day := NA_real_]
      
      write_parquet(DNI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/1_MONTHLY/DIR/DNI/DNI_REAL_ZONE", zone, "_", year, month, ".parquet"))
      
      rm(DNI_name, DNI_CLEAR, DNI_REAL)
      
      # ======================================================
      # BHI REAL
      # ======================================================
      
      message("  BHI")
      
      BHI_CLEAR <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIR/BHI", BHI_name)))[, .(day)]
      BHI_REAL <- data.table(day = round(BHI_CLEAR$day * df_data$CDF))
      BHI_REAL[day <= 0, day := NA_real_]
      
      write_parquet(BHI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/1_MONTHLY/DIR/BHI/BHI_REAL_ZONE", zone, "_", year, month, ".parquet"))
      
      rm(BHI_name, BHI_REAL)
      
      # ======================================================
      # DHI REAL
      # ======================================================
      
      message("  DHI")
      
      DHI_CLEAR <- data.table(read_parquet(file.path("SOLAR_DATA/2_MONTH/DIF/DHI", DHI_name)))[, .(day)]
      DHI_REAL <- data.table(day = round((DHI_CLEAR$day + BHI_CLEAR$day) * df_data$CGF - BHI_CLEAR$day * df_data$CDF))
      DHI_REAL[day <= 0, day := NA_real_]
      
      write_parquet(DHI_REAL, paste0("C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/1_MONTHLY/DIF/DHI/DHI_REAL_ZONE", zone, "_", year, month, ".parquet"))
      
      rm(BHI_CLEAR, DHI_name, DHI_CLEAR, DHI_REAL, df_data)
    }
  }
  
  rm(spdf, dataframe)
  gc()
}