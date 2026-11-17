# ============================================================
# Packages
# ============================================================

library(sf)
library(raster)
library(arrow)
library(data.table)

# ============================================================
# Fonctions
# ============================================================

radians <- function(x) x * pi / 180

z2p <- function(elevation) {
  1013.25 * (1 - 6.5e-3 * elevation / 288.15)^5.2561
}

wvapsat <- function(tempK) {
  6.112 * exp(17.67 * (tempK - 273.15) / (tempK - 29.65))
}

WVP2 <- function(RH, SVP) {
  (RH / 100) * SVP
}

sunr <- function(jd) {
  1 + 0.033 * cos(2 * pi * jd / 365)
}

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
} # Julian Date (Fliegel & Van Flandern)

Irradiance <- function(height, ozone, albedo, AOD_0.47, AOD_0.55, tempK, RH, zenith, jd) {
  args <- list(height, ozone, albedo, AOD_0.47, AOD_0.55, tempK, RH, zenith, jd)
  if (length(unique(vapply(args, length, integer(1)))) != 1L) stop("Tous les arguments doivent avoir la même longueur.")
  if (any(tempK < 153, na.rm = TRUE)) stop("La température doit être en Kelvin (> 153 K).")
  if (any(RH < 0 | RH > 100, na.rm = TRUE)) stop("RH doit être comprise entre 0 et 100 %.")
  if (any(zenith < 0 | zenith > 180, na.rm = TRUE)) stop("L'angle zénithal doit être compris entre 0 et 180 degrés.")
  n <- length(zenith)
  DNI <- rep(NA_real_, n)
  BHI <- rep(NA_real_, n)
  DHI <- rep(NA_real_, n)
  valid <- !is.na(height) & !is.na(ozone) & !is.na(albedo) & !is.na(AOD_0.47) & !is.na(AOD_0.55) & !is.na(tempK) & !is.na(RH) & !is.na(zenith) & !is.na(jd)
  day <- valid & zenith < 90
  night <- valid & zenith >= 90
  DNI[night] <- 0
  BHI[night] <- 0
  DHI[night] <- 0
  if (any(day)) {
    Isc <- 1361
    ssctalb <- 0.85
    Fc <- 0.84
    theta <- radians(zenith[day])
    cos_theta <- cos(theta)
    Pz <- z2p(height[day])
    Mr <- (1.002432 * cos_theta^2 + 0.148386 * cos_theta + 0.0096467) / (cos_theta^3 + 0.149864 * cos_theta^2 + 0.0102963 * cos_theta + 0.000303978)
    Ma <- Mr * Pz / 1013.25
    SVP <- wvapsat(tempK[day])
    wvp <- WVP2(RH[day], SVP)
    Wprec <- 0.493 * wvp / tempK[day]
    rho2 <- sunr(jd[day])
    E0 <- Isc * (1 / rho2)^2
    TauR <- exp(-0.0903 * Ma^0.84 * (1 + Ma - Ma^1.01))
    ozone_mass <- ozone[day] * Ma
    TauO <- 1 - 0.1611 * ozone_mass * (1 + 139.48 * ozone_mass)^(-0.3035) - 0.002715 * ozone_mass * (1 + 0.044 * ozone_mass + 0.0003 * ozone_mass^2)^(-1)
    TauG <- exp(-0.0127 * Ma^0.26)
    water_mass <- Wprec * Ma
    TauW <- 1 - 2.4959 * water_mass / ((1 + 79.034 * water_mass)^0.6828 + 6.385 * water_mass)
    Taua <- 0.2758 * AOD_0.47[day] + 0.35 * AOD_0.55[day]
    TauA <- exp(-Taua^0.873 * (1 + Taua - Taua^0.7088) * Ma^0.9108)
    TauAA <- 1 - (1 - ssctalb) * (1 - Ma + Ma^1.06) * (1 - TauA)
    DNI_day <- 0.9662 * E0 * TauA * TauW * TauG * TauO * TauR
    BHI_day <- DNI_day * cos_theta
    Idr <- 0.79 * E0 * cos_theta * TauAA * TauW * TauG * TauO * (0.5 * (1 - TauR) + Fc * (1 - TauA / TauAA)) / (1 - Ma + Ma^1.02)
    Rs <- 0.0685 + (1 - Fc) * (1 - TauA / TauAA)
    DHI_day <- Idr / (1 - albedo[day] * Rs)
    DNI[day] <- DNI_day
    BHI[day] <- BHI_day
    DHI[day] <- DHI_day
  }
  return(data.frame(DNI = DNI, BHI = BHI, DHI = DHI))
} # Irradiance ciel clair Modèle Bird

# ============================================================
# Variables
# ============================================================

setwd("C:/Users/William/Documents/IRRADIANCE/DATA/")

CRS_ETRS89 <- CRS("+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs")
zones <- sprintf("%02d", 0:13) # 0:64
years <- c(2000:2020)
months <- sprintf("h%02d", 0:12) # 0:12
hours <- sprintf("h%02d", 0:23) # 0:23

# ============================================================
# Données
# ============================================================

DEM <- raster("DEM/DEM_ID_FR_ETRS89.tif")
zones_shp <- st_read("EMPRISE/ZONE/ZONE_FR_ETRS89.shp")
RH_files <- list.files(path = "SATELLITE/ECMWF_ERA5_RH")
tempK_files <- list.files(path = "SATELLITE/ECMWF_ERA5_TEMPERATURE")
AOD47_files <- grep("Optical_Depth_047", list.files(path = "SATELLITE/MCD19A2_061"), value = TRUE)
AOD55_files <- grep("Optical_Depth_055", list.files(path = "SATELLITE/MCD19A2_061"), value = TRUE)
O3_files <- list.files(path = "SATELLITE/MOD08_MYD08_M3_061")
alphag_files <- list.files(path = "SATELLITE/MCD43A3_061")
zenith_files <- list.files(path = "SOLAR_DATA/ZENITH/")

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
  
  # ==========================================================
  # Table principale
  # ==========================================================
  
  dataframe <- data.table(height = zone_rast_df[, 3])
  
  # ==========================================================
  # Boucle sur les années
  # ==========================================================
  
  for (year in years) {
    # Définition des mois en fonction de l'année
    if (year == 2000) {
      months <- sprintf("%02d", 3:12)
    } else if (year == 2020) {
      months <- sprintf("%02d", 1:6)
    } else {
      months <- sprintf("%02d", 1:12)
    }

    # ========================================================
    # Boucle sur les mois
    # ========================================================
    
    for (month in months) {
      message("  Année ", year, " - mois ", month)
      
      # ======================================================
      # Tables de sortie
      # ======================================================
      
      df_data <- copy(dataframe)
      df_dni <- data.table(matrix(nrow = nrow(dataframe), ncol = 1))
      df_bhi <- data.table(matrix(nrow = nrow(dataframe), ncol = 1))
      df_dhi <- data.table(matrix(nrow = nrow(dataframe), ncol = 1))
      
      # ======================================================
      # Zénith du 15 du mois
      # ======================================================
      
      zenith_file <- zenith_files[substr(zenith_files, 12, 13) == zone & substr(zenith_files, 15, 16) == month]
      if (length(zenith_file) != 1) {
        warning("Fichier ZENITH introuvable ou non unique : zone ", zone, " mois ", month)
        next
      }
      zen <- data.table(read_parquet(file.path("SOLAR_DATA/ZENITH", zenith_file)))
      
      # ======================================================
      # Données atmosphériques du mois
      # ======================================================
      
      RH_file <- grep(paste0(year, month), RH_files, value = TRUE)
      tempK_file <- grep(paste0(year, month), tempK_files, value = TRUE)
      AOD47_file <- grep(paste0(year, month), AOD47_files, value = TRUE)
      AOD55_file <- grep(paste0(year, month), AOD55_files, value = TRUE)
      O3_file <- grep(paste0(year, month), O3_files, value = TRUE)
      alphag_file <- grep(paste0(year, month), alphag_files, value = TRUE)
      RH <- raster(file.path("SATELLITE/ECMWF_ERA5_RH", RH_file))
      tempK <- raster(file.path("SATELLITE/ECMWF_ERA5_TEMPERATURE", tempK_file))
      AOD47 <- raster(file.path("SATELLITE/MCD19A2_061", AOD47_file))
      AOD55 <- raster(file.path("SATELLITE/MCD19A2_061", AOD55_file))
      O3 <- raster(file.path("SATELLITE/MOD08_MYD08_M3_061", O3_file))
      alphag <- raster(file.path("SATELLITE/MCD43A3_061", alphag_file))
      
      # ======================================================
      # Extraction sur les pixels du DEM
      # ======================================================
      
      df_data[, O3 := round(extract(O3, spdf, method = "simple"), digits = 2)]
      df_data[, alphag := round(extract(alphag, spdf, method = "simple"), digits = 2)]
      df_data[, AOD47 := round(extract(AOD47, spdf, method = "simple"), digits = 2)]
      df_data[, AOD55 := round(extract(AOD55, spdf, method = "simple"), digits = 2)]
      df_data[, tempK := round(extract(tempK, spdf, method = "simple"), digits = 1)]
      df_data[, RH := round(extract(RH, spdf, method = "simple"), digits = 2)]
      
      rm(RH, tempK, AOD47, AOD55, O3, alphag)
      gc()
      
      # ======================================================
      # Boucle sur les 24 heures du 15
      # ======================================================
      
      for (hour in hours) {
        hour_num <- as.numeric(substr(hour, 2, 3))
        jd <- JDymd(year = year, month = as.numeric(month), day = 15, hour = hour_num, minute = 0, sec = 0, tz = "Europe/Paris")

        # ====================================================
        # Données nécessaires au modèle d'irradiance
        # ====================================================
        
        df_insol <- cbind(df_data, zen[[hour]], jd = jd)
        setnames(df_insol, c("height", "O3", "alphag", "AOD47", "AOD55", "tempK", "RH", "zen", "jd"))
        
        # ====================================================
        # Irradiance ciel clair
        # ====================================================
        
        insol <- Irradiance(df_insol$height, df_insol$O3, df_insol$alphag, df_insol$AOD47, df_insol$AOD55, df_insol$tempK, df_insol$RH, df_insol$zen, df_insol$jd)
        
        # ====================================================
        # Rayonnement direct(DNI)
        # Pour l'instant DNI conservé sans correction 
        # de la pente (hsh) et de l'ombre (shade)
        #
        # Rayonnement direct horizontal (BHI)
        # Correction par DNI * cos(angle zénital)
        #
        # Rayonnement diffus (DHI)
        # Pour l'instant DHI conservé sans correction
        # de Sky View Factor
        # ====================================================
        
        df_dni[, (hour) := round(insol$DNI, digits = 0)]
        df_bhi[, (hour) := round(insol$BHI, digits = 0)]
        df_dhi[, (hour) := round(insol$DHI, digits = 0)]
        
        rm(df_insol, insol)
      }
      
      # ======================================================
      # Suppression de la colonne temporaire
      # ======================================================
      
      df_dni[, (1) := NULL]
      df_bhi[, (1) := NULL]
      df_dhi[, (1) := NULL]
      
      # ======================================================
      # Sommes journalières
      #
      # Pas temporel = 1 heure
      # somme des W/m² horaires -> Wh/m²/jour
      # ======================================================
      
      df_dni[, day := rowSums(.SD, na.rm = TRUE), .SDcols = hours]
      df_bhi[, day := rowSums(.SD, na.rm = TRUE), .SDcols = hours]
      df_dhi[, day := rowSums(.SD, na.rm = TRUE), .SDcols = hours]
      
      # ======================================================
      # Remplacement des journées entièrement nulles par NA
      # ======================================================
      
      df_dni[df_dni == 0] <- NA
      df_bhi[df_bhi == 0] <- NA
      df_dhi[df_dhi == 0] <- NA
      
      # ======================================================
      # Écriture
      # ======================================================
      
      write_parquet(df_dni, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/1_MONTHLY/DIR/DNI/DNI_CLEAR_ZONE', zone, '_', year, month, '.parquet'))
      write_parquet(df_bhi, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/1_MONTHLY/DIR/BHI/BHI_CLEAR_ZONE', zone, '_', year, month, '.parquet'))
      write_parquet(df_dhi, paste0('C:/Users/William/Documents/IRRADIANCE/DATA/SOLAR_DATA/1_MONTHLY/DIF/DHI/DHI_CLEAR_ZONE', zone, '_', year, month, '.parquet'))
      
      # ======================================================
      # Nettoyage
      # ======================================================
      
      rm(df_data, zen, df_dni, df_bhi, df_dhi)
      gc()
    }
  }
  
  # ==========================================================
  # Nettoyage de la zone
  # ==========================================================
  
  rm(zone_shp, zone_rast, spdf, dataframe)
  gc()
}
