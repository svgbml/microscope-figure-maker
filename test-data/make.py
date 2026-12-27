# Makes the small TIFF files for test.js with other people's software, so that the reader is not only tested on its own output.
# pip install tifffile imagecodecs pillow numpy ; python make.py
import json, os
import numpy as np, tifffile
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)))
y, x = np.mgrid[0:40, 0:50]
g8 = ((x * 5 + y * 3) % 256).astype(np.uint8)
g16 = (x * 1200 + y * 37).astype(np.uint16)
f32 = (x * 0.5 - y * 0.25).astype(np.float32)
rgb = np.stack([g8, g8 * 7, 255 - g8], -1).astype(np.uint8)
want = {}
def put(name, a, **k):
    tifffile.imwrite(name, a, **k)
    if not k.pop('stack', False): want[name] = a
put('gray8.tif', g8, photometric='minisblack')
put('gray16-be-lzw-predictor.tif', g16, byteorder='>', compression='lzw', predictor=True, rowsperstrip=7, photometric='minisblack')
put('gray16-deflate-tiled.tif', g16, compression='zlib', tile=(16, 16), photometric='minisblack')
put('float32.tif', f32, photometric='minisblack')
put('rgb-packbits.tif', rgb, compression='packbits', photometric='rgb')
put('rgb-planar-lzw.tif', np.moveaxis(rgb, -1, 0), compression='lzw', photometric='rgb', planarconfig='separate')
put('white-is-zero.tif', g8, photometric='miniswhite')
stack = np.stack([g16, g16 // 2, 60000 - g16]).astype(np.uint16)
tifffile.imwrite('imagej-stack.tif', stack, imagej=True, resolution=(1 / 0.325, 1 / 0.325), metadata={'unit': 'um', 'axes': 'CYX'})
tifffile.imwrite('ome.ome.tif', stack, photometric='minisblack', metadata={'axes': 'CYX', 'PhysicalSizeX': 162.5, 'PhysicalSizeXUnit': 'nm', 'PhysicalSizeY': 162.5, 'PhysicalSizeYUnit': 'nm'})
tifffile.imwrite('dpi300.tif', g8, resolution=(300, 300), resolutionunit='INCH', metadata=None)
tifffile.imwrite('camera-cm.tif', g8, resolution=(40000, 40000), resolutionunit='CENTIMETER', metadata=None)
big = np.random.default_rng(1).integers(0, 256, (120, 160), dtype=np.uint8) & 0xF3  # enough codes to fill the LZW table
Image.fromarray(big).save('pillow-lzw.tif', compression='tiff_lzw')
Image.fromarray(rgb).quantize(32).save('palette.tif')
want['pillow-lzw.tif'] = big
want['palette.tif'] = np.asarray(Image.open('palette.tif').convert('RGB'))
want['rgb-planar-lzw.tif'] = rgb
def weights(a):  # a checksum that depends on place as well as value
    v = a.astype(np.float64).ravel()
    return float(np.dot(v, np.arange(v.size) % 997 + 1))
out = {k: {'w': int(a.shape[1]), 'h': int(a.shape[0]), 'channels': 3 if a.ndim == 3 else 1, 'sum': weights(255 - a if k.startswith('white') else a)} for k, a in want.items()}
out['stack'] = [weights(a) for a in stack]
json.dump(out, open('expected.json', 'w'), indent=1)
