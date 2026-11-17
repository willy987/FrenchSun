# ============================================================
# Packages
# ============================================================

library(terra)
library(data.table)

# ============================================================
# Variables
# ============================================================

setwd("C:/Users/William/Documents/IRRADIANCE/DATA/")

dir_download <- "C:/Users/William/Documents/IRRADIANCE/DATA/BAN/"

list_download <- list.files(dir_download, pattern = "\\.csv$", full.names = TRUE)

# ============================================================
# Données
# ============================================================

dem <- rast("DEM/DEM_ID_FR_ETRS89.tif")

rast_zone <- dem[[2]]
rast_sid <- dem[[3]]

# ============================================================
# Liste de stockage des départements
# ============================================================

list_ban <- vector("list", length(list_download))

# ============================================================
# Boucle sur les fichiers BAN
# ============================================================

for (i in seq_along(list_download)) {
  
  file <- list_download[i]
  
  message("Traitement ", i, "/", length(list_download), " : ", basename(file))
  
  # ==========================================================
  # Lecture
  # ==========================================================
  
  ban <- fread(file, encoding = "UTF-8")
  
  # ==========================================================
  # Garder uniquement les adresses certifiées
  # ==========================================================
  
  ban <- ban[certification_commune == 1]
  
  # ==========================================================
  # Codes département / commune
  # ==========================================================
  
  ban[, code_dep := substr(code_insee, 1, 2)]
  ban[, code_com := substr(code_insee, 3, 5)]
  
  # ==========================================================
  # Nettoyage de l'indice de répétition
  # ==========================================================
  
  ban[!is.na(rep) & trimws(rep) == "", rep := NA_character_]
  
  # ==========================================================
  # Adresse complète
  # ==========================================================
  
  ban[, adresse := paste0(numero, ifelse(is.na(rep), "", paste0(" ", rep)), " ", nom_voie, " ", code_postal, " ", nom_commune)]
  
  # ==========================================================
  # Conversion en objet spatial
  # ==========================================================
  
  ban_shp <- vect(ban, geom = c("lon", "lat"), crs = "EPSG:4326")
  
  # ==========================================================
  # Projection dans le CRS du raster
  # ==========================================================
  
  ban_shp <- project(ban_shp, crs(dem))
  
  # ==========================================================
  # Extraction des rasters
  # ==========================================================
  
  zone <- extract(rast_zone, ban_shp)[, 2]
  sid <- extract(rast_sid, ban_shp)[, 2]
  
  # ==========================================================
  # Ajout à la table BAN
  # ==========================================================
  
  ban[, `:=`(zone = zone, sid = sid)]
  
  # ==========================================================
  # Conserver uniquement les colonnes finales
  # ==========================================================
  
  ban <- ban[, .(code_dep, code_com, adresse, lon, lat, zone, sid)]
  
  # ==========================================================
  # Stockage dans la liste
  # ==========================================================
  
  list_ban[[i]] <- ban
  
  # ==========================================================
  # Nettoyage
  # ==========================================================
  
  rm(ban, ban_shp, zone, sid)
  gc()
}

# ============================================================
# Agrégation nationale
# ============================================================

adresses <- rbindlist(list_ban, use.names = TRUE, fill = FALSE)

# ============================================================
# Libération de la liste
# ============================================================

rm(list_ban)
gc()

# ============================================================
# Identifiant unique national
# ============================================================

adresses[, code_adr := .I]

# ============================================================
# Ordre final des colonnes
# ============================================================

setcolorder(adresses, c("code_adr", "code_dep", "code_com", "adresse", "lon", "lat", "zone", "sid"))

# ============================================================
# Contrôles
# ============================================================

print(dim(adresses))
print(head(adresses))

# ============================================================
# Export final
# ============================================================

fwrite(adresses, "C:/Users/William/Documents/IRRADIANCE/DATA/POSTGRESQL/adresse.csv", sep = ",", na = NA)