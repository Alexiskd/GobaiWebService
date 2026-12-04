#!/usr/bin/env bash
# Extraits des sources de CesiumJS utiles à la couche unique.
set -e
mkdir c && cd c
npm pack cesium@1.148.1 --silent >/dev/null && tar xzf cesium-1.148.1.tgz && V=$(node -p "require('./package/package.json').dependencies['@cesium/engine']") && echo "engine $V" && rm -rf package
npm pack "@cesium/engine@$V" --silent >/dev/null && tar xzf cesium-engine-*.tgz && cd package/Source
montre() { echo "=================== $1 : $2"; grep -n "$2" "$1" | head -5; L=$(grep -n "$2" "$1" | head -1 | cut -d: -f1); [ -n "$L" ] && sed -n "$((L)),$((L+$3))p" "$1"; }
montre Scene/ImageryLayer.js "minimumTerrainLevel" 3
grep -n "_minimumTerrainLevel\|_maximumTerrainLevel" Scene/ImageryLayer.js
montre Scene/ImageryLayer.js "ImageryLayer.prototype._createTileImagerySkeletons = function" 70
montre Scene/ImageryLayer.js "ImageryLayer.prototype._requestImagery = function" 75
montre Scene/ImageryLayer.js "ImageryLayer.prototype._createTexture = function" 75
montre Scene/TileImagery.js "TileImagery.prototype.processStateMachine = function" 80
montre Core/TileProviderError.js "TileProviderError.reportError = function" 45
montre Scene/ImageryProvider.js "ImageryProvider.loadImage = function" 30
grep -n "imageOrientation\|premultiplyAlpha\|colorSpaceConversion" Core/Resource.js | head
montre Scene/Imagery.js "Imagery.prototype.releaseReference = function" 30
grep -n "cancel" Core/RequestScheduler.js | head -30
grep -n "westProjected\|eastProjected\|southProjected\|northProjected" Scene/UrlTemplateImageryProvider.js | head
montre Scene/UrlTemplateImageryProvider.js "UrlTemplateImageryProvider.prototype.requestImage = function" 25
grep -n "flipY\|ImageBitmap" Renderer/Texture.js | head -30
grep -n "highDynamicRange\|_hdr =" Scene/Scene.js | head -12
grep -n "tilesLoaded" Scene/Globe.js Scene/QuadtreePrimitive.js | head
montre Scene/QuadtreePrimitive.js "get: function () {" 3
grep -n "preloadSiblings\|preloadAncestors\|loadingDescendantLimit\|tileCacheSize" Scene/Globe.js | head
L=$(grep -n "vec4 sampleAndBlend" Shaders/GlobeFS.glsl | head -1 | cut -d: -f1); echo "=================== GlobeFS sampleAndBlend"; sed -n "$L,$((L+105))p" Shaders/GlobeFS.glsl
grep -n "maximumRequestsPerServer\|maximumRequests =" Core/RequestScheduler.js | head
