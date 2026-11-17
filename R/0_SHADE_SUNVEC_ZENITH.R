# ============================================================
# Packages
# ============================================================

library(raster)
library(sp)
library(data.table)
library(arrow)

# ============================================================
# Variables
# ============================================================

setwd("C:/Users/william/Documents/IRRADIANCE/DATA/")

dir_sunvec <- "C:/Users/william/Documents/IRRADIANCE/DATA/SOLAR_DATA/SUNVEC/"
dir_zenith <- "C:/Users/william/Documents/IRRADIANCE/DATA/SOLAR_DATA/ZENITH/"
dir_daylight <- "C:/Users/william/Documents/IRRADIANCE/DATA/SOLAR_DATA/DAYLIGHT/"
dir_shade <- "C:/Users/william/Documents/IRRADIANCE/DATA/SOLAR_DATA/SHADE/"
dir.create(dir_sunvec, recursive = TRUE, showWarnings = FALSE)
dir.create(dir_zenith, recursive = TRUE, showWarnings = FALSE)
dir.create(dir_daylight, recursive = TRUE, showWarnings = FALSE)
dir.create(dir_shade, recursive = TRUE, showWarnings = FALSE)

year <- 2010
months_to_process <- 1:12
zones <- sprintf("%02d", 0:64)
hours_ref <- 0:23
hours_names <- sprintf("h%02d", hours_ref)

# ============================================================
# Données
# ============================================================

DEM <- raster("DEM/DEM_FR_90m_ETRS89.tif")
zones_vect <- shapefile("EMPRISE/ZONE/ZONE_FR_ETRS89.shp")

# ============================================================
# Julian Day
# Fliegel & Van Flandern
# ============================================================

JDymd <- function(year, month, day, hour = 12, minute = 0, sec = 0, tz = "UTC") {
  date_local <- ISOdatetime(year, month, day, hour, minute, sec, tz = tz)
  date_utc <- as.POSIXlt(date_local, tz = "UTC")
  Y <- date_utc$year + 1900
  M <- date_utc$mon + 1
  D <- date_utc$mday
  hour_utc <- date_utc$hour + date_utc$min / 60 + date_utc$sec / 3600
  a <- (14 - M) %/% 12
  y <- Y + 4800 - a
  m <- M + 12 * a - 3
  JDN <- D + (153 * m + 2) %/% 5 + 365 * y + y %/% 4 - y %/% 100 + y %/% 400 - 32045
  jd <- JDN - 0.5 + hour_utc / 24
  return(jd)
}

# ============================================================
# Décalage horaire Europe/Paris
# ============================================================

timezone_offset <- function(year, month, day) {
  date_local <- ISOdatetime(year, month, day, 12, 0, 0, tz = "Europe/Paris")
  offset <- format(date_local, format = "%z")
  sign_tz <- ifelse(substr(offset, 1, 1) == "-", -1, 1)
  hours <- as.numeric(substr(offset, 2, 3))
  minutes <- as.numeric(substr(offset, 4, 5))
  return(sign_tz * (hours + minutes / 60))
}

# ============================================================
# Vecteur solaire
# ============================================================

sunvector_monthly <- function(jd, latitude_rad, longitude_hour) {
  hour_utc <- ((jd - floor(jd)) * 24 + 12) %% 24
  EqTime <- insol::eqtime(jd)
  solar_time <- hour_utc + longitude_hour + EqTime / 60
  omega <- pi / 12 * (solar_time - 12)
  delta <- insol::radians(insol::declination(jd))
  svx <- -sin(omega) * cos(delta)
  svy <- sin(latitude_rad) * cos(omega) * cos(delta) - cos(latitude_rad) * sin(delta)
  svz <- cos(latitude_rad) * cos(omega) * cos(delta) + sin(latitude_rad) * sin(delta)
  return(list(svx = svx, svy = svy, svz = svz))
}

# ============================================================
# Lever / coucher du Soleil
# ============================================================

sunrise_sunset <- function(jd, latitude_rad, longitude_hour, tmz) {
  EqTime <- insol::eqtime(jd)
  delta <- insol::radians(insol::declination(jd))
  h0 <- insol::radians(-0.833)
  cos_omega_raw <- (sin(h0) - sin(latitude_rad) * sin(delta)) / (cos(latitude_rad) * cos(delta))
  polar_night <- cos_omega_raw > 1
  polar_day <- cos_omega_raw < -1
  cos_omega <- pmax(-1, pmin(1, cos_omega_raw))
  omega <- acos(cos_omega)
  solar_noon <- 12 + tmz - longitude_hour - EqTime / 60
  sunrise <- solar_noon - 12 * omega / pi
  sunset <- solar_noon + 12 * omega / pi
  daylength <- 24 * omega / pi
  sunrise[polar_night | polar_day] <- NA_real_
  sunset[polar_night | polar_day] <- NA_real_
  daylength[polar_night] <- 0
  daylength[polar_day] <- 24
  return(list(sunrise = sunrise, sunset = sunset, daylength = daylength))
}

# ============================================================
# Boucle sur les zones
# ============================================================

for (zone in zones) {
  message("Zone ", zone)
  zone_vect <- zones_vect[zones_vect$id == as.numeric(zone), ]
  if (length(zone_vect) == 0) {
    warning("Zone ", zone, " absente du shapefile.")
    next
  }
  
  # ==========================================================
  # Extraction du raster de la zone
  # ==========================================================
  
  zone_rast <- crop(DEM, zone_vect)
  zone_rast <- mask(zone_rast, zone_vect)
  
  # Masque NA conservé pendant tous les calculs
  zone_values <- getValues(zone_rast)
  na_zone <- is.na(zone_values)
  valid_cells <- which(!na_zone)
  n_pixels <- length(valid_cells)
  if (n_pixels == 0) {
    warning("Aucun pixel valide dans la zone ", zone)
    next
  }
  
  # ==========================================================
  # Coordonnées XY des pixels valides
  # ==========================================================
  
  zone_xy <- xyFromCell(zone_rast, valid_cells)
  zone_xy <- as.data.frame(zone_xy)
  
  # ==========================================================
  # Transformation ETRS89 -> WGS84 des pixels
  # ==========================================================
  
  points_vect <- SpatialPoints(zone_xy, proj4string = CRS(projection(DEM)))
  points_4326 <- spTransform(points_vect, CRS("+init=epsg:4326"))
  coords <- coordinates(points_4326)
  lon <- coords[, 1]
  lat <- coords[, 2]
  latitude_rad <- insol::radians(lat)
  longitude_hour <- lon / 15
  rm(zone_values, zone_xy, points_vect, points_4326, coords)
  gc()
  
  # ==========================================================
  # Coordonnées représentatives de la zone
  # ==========================================================
  
  zone_4326 <- spTransform(zone_vect, CRS("+init=epsg:4326"))
  zone_coord <- coordinates(zone_4326)
  zone_lon <- zone_coord[1, 1]
  zone_lat <- zone_coord[1, 2]
  zone_latitude_rad <- insol::radians(zone_lat)
  zone_longitude_hour <- zone_lon / 15
  
  # ==========================================================
  # Boucle sur les mois
  # ==========================================================
  
  for (month in months_to_process) {
    message("  Mois ", sprintf("%02d", month))
    day <- 15
    n_hours <- length(hours_ref)
    
    # ========================================================
    # Lever / coucher / durée du jour
    # ========================================================
    
    jd_noon <- JDymd(year = year, month = month, day = day, hour = 12, minute = 0, sec = 0, tz = "Europe/Paris")
    tmz <- timezone_offset(year, month, day)
    ss <- sunrise_sunset(jd = jd_noon, latitude_rad = latitude_rad, longitude_hour = longitude_hour, tmz = tmz)
    sunrise <- ss$sunrise
    sunset <- ss$sunset
    daylight_hours <- ss$daylength
    
    # ========================================================
    # Matrices mensuelles
    # ========================================================
    
    zenith_month <- matrix(NA_real_, nrow = n_pixels, ncol = n_hours, dimnames = list(NULL, hours_names))
    shade_month <- matrix(NA_real_, nrow = n_pixels, ncol = n_hours, dimnames = list(NULL, hours_names))
    
    # ========================================================
    # Boucle sur les heures du 15
    # ========================================================
    
    for (h in seq_along(hours_ref)) {
      hour <- hours_ref[h]
      message("    Heure ", sprintf("%02d", hour))
      jd <- JDymd(year = year, month = month, day = day, hour = hour, minute = 0, sec = 0, tz = "Europe/Paris")
      
      # ======================================================
      # SUNVEC par pixel
      # ======================================================
      
      sv <- sunvector_monthly(jd = jd, latitude_rad = latitude_rad, longitude_hour = longitude_hour)
      
      # ======================================================
      # SUNVEC représentatif de la zone pour doshade()
      # ======================================================
      
      sv_zone_list <- sunvector_monthly(jd = jd, latitude_rad = zone_latitude_rad, longitude_hour = zone_longitude_hour)
      sv_zone <- c(sv_zone_list$svx, sv_zone_list$svy, sv_zone_list$svz)
      
      # ======================================================
      # Ombrage topographique
      # 0 = ombre
      # 1 = Soleil visible
      # ======================================================
      
      if (sv_zone[3] > 0) {
        shade_rast <- insol::doshade(zone_rast, sv_zone)
        shade_values <- getValues(shade_rast)
        shade_values[na_zone] <- NA_real_
      } else {
        shade_values <- rep(0, ncell(zone_rast))
        shade_values[na_zone] <- NA_real_
      }
      
      # ======================================================
      # Suppression des NA selon exactement le masque du DEM
      # ======================================================
      
      shade_values <- shade_values[valid_cells]
      if (length(shade_values) != n_pixels) {
        stop("Erreur SHADE zone ", zone, " mois ", month, " heure ", hour, " : ", length(shade_values), " valeurs au lieu de ", n_pixels)
      }
      if (anyNA(shade_values)) {
        stop("Erreur SHADE zone ", zone, " mois ", month, " heure ", hour, " : NA restant après filtrage")
      }
      shade_month[, h] <- shade_values
      
      # ======================================================
      # Zénith géométrique
      # ======================================================
      
      svz_safe <- pmax(-1, pmin(1, sv$svz))
      zen <- insol::degrees(acos(svz_safe))
      zenith_month[, h] <- zen
      
      # ======================================================
      # SUNVEC
      # ======================================================
      
      sv_df <- data.frame(svx = round(sv$svx, 3), svy = round(sv$svy, 3), svz = round(sv$svz, 3))
      output_sunvec <- file.path(dir_sunvec, sprintf("SUNVEC_ZONE%s_%02d_h%02d.parquet", zone, month, hour))
      write_parquet(sv_df, output_sunvec)
      
      # ======================================================
      # Nettoyage horaire
      # ======================================================
      
      rm(sv, sv_zone_list, sv_zone, shade_values, svz_safe, zen, sv_df)
      if (exists("shade_rast")) {
        rm(shade_rast)
      }
      gc()
    }
    
    # ========================================================
    # SHADE
    # ========================================================
    
    shade_df <- as.data.frame(shade_month)
    output_shade <- file.path(dir_shade, sprintf("SHADE_ZONE%s_%02d.parquet", zone, month))
    write_parquet(shade_df, output_shade)
    
    # ========================================================
    # ZENITH
    # ========================================================
    
    zenith_df <- as.data.frame(round(zenith_month, 1))
    output_zenith <- file.path(dir_zenith, sprintf("ZENITH_ZONE%s_%02d.parquet", zone, month))
    write_parquet(zenith_df, output_zenith)
    
    # ========================================================
    # DAYLIGHT
    # ========================================================
    
    daylight_df <- data.frame(sunrise = sunrise, sunset = sunset, daylight_hours = daylight_hours)
    output_daylight <- file.path(dir_daylight, sprintf("DAYLIGHT_ZONE%s_%02d.parquet", zone, month))
    write_parquet(daylight_df, output_daylight)
    
    # ========================================================
    # Nettoyage du mois
    # ========================================================
    
    rm(jd_noon, tmz, ss, sunrise, sunset, daylight_hours, zenith_month, zenith_df, shade_month, shade_df, daylight_df)
    gc()
  }
  
  # ==========================================================
  # Nettoyage de la zone
  # ==========================================================
  
  rm(zone_vect, zone_rast, zone_4326, zone_coord, zone_lon, zone_lat, zone_latitude_rad, zone_longitude_hour, lon, lat, latitude_rad, longitude_hour, na_zone, valid_cells, n_pixels)
  gc()
}
