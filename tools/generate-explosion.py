"""Optional authoring tool: bake a transparent, turbulent fireball flipbook.
Requires NumPy, SciPy and Pillow. No Python dependencies at game runtime.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import zoom, map_coordinates

N, COLS, FRAMES = 192, 6, 24
rng = np.random.default_rng(6319)
coords = (np.arange(N) + .5 - N/2)/(N/2)
y, x = np.meshgrid(coords, coords, indexing='ij')
# Coherent multiscale turbulence, reused throughout the animation.
noise = np.zeros((N, N))
for n, amp in [(5, .49), (12, .27), (27, .15), (59, .07), (96, .02)]:
    grid = rng.random((n,n))
    noise += amp * zoom(grid, N/n, order=3)[:N,:N]
noise = (noise-noise.min())/(noise.max()-noise.min())
angles = rng.uniform(0,2*np.pi,14)
radial = rng.uniform(.1,.85,14)
sizes = rng.uniform(.21,.46,14)
# A hot, uneven central core plus turbulent ejecta lobes.
colors = np.array([[7,4,8],[40,10,12],[115,24,12],[231,62,12],[255,142,32],[255,221,125],[255,250,226],[255,255,255]])
stops = np.array([0,.12,.28,.44,.61,.78,.93,1.12])
atlas = Image.new('RGBA', (COLS*N, ((FRAMES+COLS-1)//COLS)*N))
for i in range(FRAMES):
    t=i/(FRAMES-1)
    expansion=.25+.72*(1-np.exp(-t*3.8))
    X=x/expansion; Y=y/expansion
    r=np.hypot(X,Y)
    # Advect the fine texture outward as the fireball expands.
    rot=.16*t
    xx=X*np.cos(rot)-Y*np.sin(rot); yy=X*np.sin(rot)+Y*np.cos(rot)
    n=map_coordinates(noise,[(yy*.78+.5)*(N-1),(xx*.78+.5)*(N-1)],order=1,mode='reflect')
    lobes=np.exp(-(r/.44)**2)*1.25
    for a,dist,s in zip(angles,radial,sizes):
        lobes+=np.exp(-((X-np.cos(a)*dist*.73)**2+(Y-np.sin(a)*dist*.73)**2)/(s*s))*.52
    shape=np.clip(lobes*(.48+1.05*n)-.14,0,1.4)
    # Irregular edge plus thin, translucent plasma vapor; not an atmospheric smoke cloud.
    shape*=np.clip((1.10-r)/.28,0,1)
    detail=np.clip((1-np.exp(-shape*1.12))*(.42+1.08*n),0,1.25)
    heat=detail*(1.12-.65*t)+.06*(1-t)
    heat+=np.exp(-(r/.27)**2)*.34*np.exp(-t*9)
    rgb=np.stack([np.interp(heat,stops,colors[:,k]) for k in range(3)],axis=-1)
    alpha=np.clip(shape*1.50,0,1)*((1-t)**.9)*np.minimum(1,.65+i*.35)
    # Last frame is fully transparent; all frame borders remain transparent.
    rgba=np.dstack((rgb,np.clip(alpha*255,0,255))).astype(np.uint8)
    rgba[rgba[:,:,3]==0,:3]=0
    atlas.paste(Image.fromarray(rgba,'RGBA'),((i%COLS)*N,(i//COLS)*N))
path=Path(__file__).resolve().parents[1]/'assets/effects/explosion-v953.webp'
atlas.save(path,format='WEBP',lossless=True,method=6)
# Human-readable frame preview (not required by runtime).
preview=Image.new('RGB',(N*6,N*2),(7,17,28))
for j,i in enumerate([0,2,4,6,8,10,12,14,16,18,20,22]):
    tile=atlas.crop(((i%COLS)*N,(i//COLS)*N,(i%COLS+1)*N,(i//COLS+1)*N))
    preview.paste(tile,((j%6)*N,(j//6)*N),tile)
if len(sys.argv)>1:
    preview.save(sys.argv[1])
print(path, path.stat().st_size)
