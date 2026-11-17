library(sp)
library(raster)
library(terra)

setwd('C:/Users/William/Documents/IRRADIANCE/DATA/')
CRS_ETRS89 <- CRS('+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs')

# ============================================================
# PREPARATION EMPRISE
# ============================================================

DEM_ETRS89 <- raster('DEM/DEM_FR_90m_ETRS89.tif')
projection(DEM_ETRS89) <- CRS_ETRS89
ext <- extent(DEM_ETRS89)
res <- 90
r <- raster(ext, res = res, crs = CRS_ETRS89)
r_df <- data.frame(rasterToPoints(r, spatial = TRUE))
ID_df <- data.frame(r_df, id = seq_len(nrow(r_df)))
write.csv(ID_df,'C:/Users/willi/OneDrive/Documents/IRRADIANCE/DATA/EMPRISE/XY_ID_ETRS89.csv', row.names = FALSE)
coordinates(ID_df) <- ~ x + y
projection(ID_df) <- CRS_ETRS89
gridded(ID_df) <- TRUE
ID_rast <- raster(ID_df)
writeRaster(ID_rast, paste('EMPRISE/ID_ETRS89.tif'))

