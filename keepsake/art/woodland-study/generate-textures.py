"""Deterministic, seamless material maps; no third-party artwork."""
from pathlib import Path
import numpy as np
from PIL import Image
OUT=Path(__file__).with_name('textures');OUT.mkdir(exist_ok=True)
def save(name,color,height,rough,strength):
    Image.fromarray(np.uint8(np.clip(color,0,255))).save(OUT/(name+'-color.png'))
    dx=(np.roll(height,-1,1)-np.roll(height,1,1))*strength
    dy=(np.roll(height,-1,0)-np.roll(height,1,0))*strength
    n=np.stack((-dx,dy,np.ones_like(dx)),axis=-1);n/=np.linalg.norm(n,axis=-1)[...,None]
    Image.fromarray(np.uint8(np.clip((n*.5+.5)*255,0,255))).save(OUT/(name+'-normal.png'))
    # ORM: unused occlusion and metallic fixed; roughness in green for glTF.
    orm=np.stack((np.ones_like(height)*255,np.clip(rough,0,1)*255,np.zeros_like(height)),axis=-1)
    Image.fromarray(np.uint8(orm)).save(OUT/(name+'-orm.png'))
def field(n,seed):
    rng=np.random.default_rng(seed);y,x=np.mgrid[:n,:n]/n;v=np.zeros((n,n))
    for freq,amp in [(1,.5),(3,.22),(9,.1),(27,.04),(81,.012)]:
        for j in range(4):
            a,b=rng.integers(-freq,freq+1,2);v+=amp*np.sin(2*np.pi*(a*x+b*y)+rng.uniform(0,6.28))/4
    return v
n=1024;y,x=np.mgrid[:n,:n]/n;t=2*np.pi
warp=y+.013*np.sin(t*x)+.007*np.sin(t*(2*x+y))+.004*np.sin(t*(3*x-2*y))
grain=np.sin(t*(warp*90+.8*np.sin(t*warp*7)))
fine=np.sin(t*(warp*270+.35*np.sin(t*x*4)))
broad=field(n,8)
wood=4.5*grain+1.5*fine+14*broad+2*np.sin(t*warp*17)
# Restrained staggered board seams, continuous at tile boundaries.
v=(y*4)%1;edge=np.exp(-(np.minimum(v,1-v)/.010)**2)
row=np.floor(y*4);u=(x+row*.25)%1;end=np.exp(-(np.minimum(u,1-u)/.0015)**2)
seam=np.maximum(edge,end*.7)
for name,base,boards in [('oak',[153,113,77],False),('floor',[139,103,70],True),('timber',[177,155,125],True)]:
    variation=wood*(.62 if name=='timber' else 1)
    if boards:variation=variation-24*seam+3*np.sin(row*2.3)
    color=np.array(base)+variation[...,None]*np.array([1,.88,.72])
    height=wood/80-(seam*.28 if boards else 0)
    save(name,color,height,.66+broad*.1, .85)
n=512;y,x=np.mgrid[:n,:n]/n;t=2*np.pi
noise=field(n,29);weave=(np.cos(t*x*128)+np.cos(t*y*128))*.5
fiber=weave*3+noise*8
save('linen',np.full((n,n,3),236)+fiber[...,None],fiber/18,np.full((n,n),.94),.16)
noise=field(n,46);speck=np.sin(t*(x*91+y*73))*np.sin(t*(y*89-x*65))
stone=noise*32+speck*2
save('stone',np.array([138,137,126])+stone[...,None],stone/70,.91+noise*.06,.6)
print('Saved 15 seamless PBR maps to',OUT)

# Bake color variants so Blender and glTF render the same tint without custom nodes.
# oak b08868: medium walnut veneer (CRT cabinet); timber f2c99f: warm honey planks (archive drawer).
for tile,tints in [('oak',['b7a18d','b08868']),('timber',['f2c99f']),('linen',['718466','e4d3b5','fff4da','b37d61','62715b'])]:
    base=np.asarray(Image.open(OUT/(tile+'-color.png')),dtype=float)/255
    for tint in tints:
        rgb=np.array([int(tint[i:i+2],16)/255 for i in (0,2,4)])
        Image.fromarray(np.uint8(np.clip(base*rgb*255,0,255))).save(OUT/(tile+'-'+tint+'-color.png'))

# Log tile (cabin walls, joists, beams): the oak grain with seasoning checks (thin dark splits
# along the grain that fade at both ends), a few small knots and broader tonal drift. Only the
# colour map is new; logs reuse the oak normal and ORM maps.
n=1024;y,x=np.mgrid[:n,:n]/n;t=2*np.pi;rng=np.random.default_rng(1017)
oak=np.asarray(Image.open(OUT/'oak-color.png'),dtype=float)
warp=y+.013*np.sin(t*x)+.007*np.sin(t*(2*x+y))+.004*np.sin(t*(3*x-2*y))
shade=np.ones((n,n))+.07*field(n,63)
for _ in range(9):
    y0,x0,length=rng.uniform(0,1),rng.uniform(0,1),rng.uniform(.25,.6)
    along=(x-x0)%1;inside=along<length
    fade=np.sin(np.pi*np.clip(along/length,0,1))**.6
    dist=np.abs(((warp-y0+.5)%1)-.5+.0018*np.sin(t*x*5))
    shade-=inside*fade*.55*np.exp(-(dist/.0016)**2)
for _ in range(5):
    cy,cx=rng.uniform(0,1,2);dy=((y-cy+.5)%1)-.5;dx=((x-cx+.5)%1)-.5
    r=np.sqrt((dx/.022)**2+(dy/.009)**2)
    shade-=.35*np.exp(-r**2)+.08*np.exp(-((r-1.6)/.35)**2)
Image.fromarray(np.uint8(np.clip(oak*shade[...,None],0,255))).save(OUT/'log-color.png')

# --- Room dressing (dressing.py): one woven rug and one sheet of printed things ------------------
# Both are drawn here from scratch. The other maps above regenerate pixel-identical.
from PIL import ImageDraw, ImageFilter
def hexrgb(h):return np.array([int(h[i:i+2],16) for i in (1,3,5)],dtype=float)
RED,INDIGO,CREAM,OCHRE,PINE=[hexrgb(h) for h in ['#742c26','#27313f','#c9ba96','#a67c3e','#34493a']]

# Flat-woven wool rug, 2.3 x 1.8 m: madder field, indigo border with a cream sawtooth, three stepped
# lozenges. Shapes are cut on a 3 px weave grid so every edge steps the way slit tapestry does.
W,H=1280,1024;gy,gx=np.mgrid[:H,:W];cell=4
qx=(gx//cell*cell+cell/2)/W;qy=(gy//cell*cell+cell/2)/H  # stepped coordinates, 0..1
ax=qx*2.3;ay=qy*1.8                                       # metres from the top-left corner
edge=np.minimum(np.minimum(ax,2.3-ax),np.minimum(ay,1.8-ay))
rug=np.empty((H,W,3));rug[:]=RED
rug[edge<.285]=INDIGO
rug[(edge>=.285)&(edge<.31)]=CREAM
rug[(edge>=.045)&(edge<.065)]=CREAM
# Sawtooth running round the border: madder teeth pointing at the field, left out of the corners.
along=np.where(np.minimum(ax,2.3-ax)<np.minimum(ay,1.8-ay),ay,ax)
tooth=np.abs((along/.19)%1-.5)*2
corner=np.maximum(np.minimum(ax,2.3-ax),np.minimum(ay,1.8-ay))<.285
rug[(edge>=.125)&(edge<.225)&((edge-.125)/.10<tooth)&~corner]=RED
# Three lozenges down the long axis; the middle one is larger.
for cx,size in [(.62,.30),(1.15,.43),(1.68,.30)]:
    d=np.abs(ax-cx)/size+np.abs(ay-.9)/(size*1.25)
    rug[d<1]=CREAM;rug[d<.86]=INDIGO;rug[d<.5]=OCHRE;rug[d<.3]=RED
# Small cream diamonds between and beside them keep the field from reading as one flat red.
for cx,cy in [(.885,.9),(1.415,.9)]+[(x,y) for x in (.885,1.415) for y in (.55,1.25)]:
    d=np.abs(ax-cx)/.055+np.abs(ay-cy)/.07
    rug[d<1]=CREAM
# Wool: weft ribs, abrash (dye lots drifting in bands across the width) and soft fibre noise.
rng=np.random.default_rng(311)
abrash=np.repeat(rng.normal(0,1,H//16+1),16)[:H];abrash=np.convolve(abrash,np.ones(24)/24,mode='same')
rib=.035*np.sin(gy*np.pi/2)+.02*np.sin(gx*np.pi/1.5)
fibre=rng.normal(0,.035,(H,W))
shade=1+abrash[:,None]*.16+rib+fibre
Image.fromarray(np.uint8(np.clip(rug*shade[...,None],0,255))).filter(ImageFilter.GaussianBlur(.6)).save(OUT/'rug-color.png')

# Printed sheet, 1024 px: a wool plaid (top-left quarter, tiles within itself), four prints and a clock face.
S=4;sheet=Image.new('RGB',(1024*S,1024*S),tuple(int(v) for v in CREAM));d=ImageDraw.Draw(sheet)
def box(x,y,w,h):return [x*S,y*S,(x+w)*S-1,(y+h)*S-1]
def rgb(c,k=1.0):return tuple(int(min(255,v*k)) for v in c)
# Plaid: 4 x 4 setts in 512 px. Twill is suggested by blending warp and weft colours 50/50.
n=512;py,px=np.mgrid[:n,:n];sett=128
def stripes(t):
    t=t%sett;c=np.empty(t.shape+(3,));c[:]=RED
    c[(t>=40)&(t<88)]=INDIGO*.8;c[(t>=60)&(t<68)]=CREAM;c[(t>=108)&(t<114)]=OCHRE
    return c
plaid=(stripes(px)+stripes(py))/2
twill=((px+py)%4<2)[...,None];plaid=np.where(twill,plaid*.94+stripes(px)*.06,plaid*.94+stripes(py)*.06)
plaid*=1+np.random.default_rng(5).normal(0,.03,(n,n,1))
plaid=Image.fromarray(np.uint8(np.clip(plaid,0,255)))
PAPER=hexrgb('#e6dcc3')
# Print 1 (512,0 512x384): ridgelines at dusk, a block print in five inks.
x0,y0,w,h=512,0,512,384
d.rectangle(box(x0,y0,w,h),fill=rgb(PAPER))
ix,iy,iw,ih=x0+44,y0+40,w-88,h-80
for k in range(ih):
    t=k/ih;c=hexrgb('#d9b98a')*(1-t)+hexrgb('#e7d3ae')*t
    d.rectangle(box(ix,iy+k,iw,1),fill=rgb(c))
d.ellipse(box(ix+iw*.62,iy+ih*.16,70,70),fill=rgb(hexrgb('#b5532f')))
rr=np.random.default_rng(42)
for layer,(base,ink) in enumerate([(.50,'#8fa3a0'),(.62,'#5f7d7c'),(.74,'#3c5a5c'),(.86,'#283547')]):
    ph=rr.uniform(0,6.28,4);pts=[]
    for k in range(0,iw+1,2):
        u=k/iw;ridge=base-.10*np.sin(u*3.1+ph[0])-.05*np.sin(u*7.3+ph[1])-.025*np.sin(u*17+ph[2])-.012*np.sin(u*41+ph[3])
        pts.append(((ix+k)*S,(iy+ih*ridge)*S))
    d.polygon(pts+[((ix+iw)*S,(iy+ih)*S),(ix*S,(iy+ih)*S)],fill=rgb(hexrgb(ink)))
for k in range(9):  # pines on the near ridge
    bx=ix+iw*(.04+.115*k+rr.uniform(-.02,.02));hh=ih*rr.uniform(.22,.40);by=iy+ih
    for j in range(4):
        ww=hh*(.30-.055*j);ty=by-hh*(.25+.2*j)
        d.polygon([((bx-ww)*S,ty*S),((bx+ww)*S,ty*S),(bx*S,(ty-hh*.34)*S)],fill=rgb(hexrgb('#1d2a2c')))
    d.rectangle([(bx-2)*S,(by-hh*.25)*S,(bx+2)*S,by*S],fill=rgb(hexrgb('#1d2a2c')))
d.rectangle(box(ix,iy,iw,ih),outline=rgb(hexrgb('#4a4336')),width=S)
# Print 2 (0,512 320x512): a fern frond, botanical plate.
x0,y0,w,h=0,512,320,512
d.rectangle(box(x0,y0,w,h),fill=rgb(PAPER*1.02))
d.rectangle(box(x0+26,y0+26,w-52,h-52),outline=rgb(hexrgb('#8a7d63')),width=S)
stem=[];N=60
for k in range(N+1):
    t=k/N;stem.append((x0+w*.5+34*np.sin(t*1.9-.5)-10,y0+h*.86-t*h*.70))
d.line([(p[0]*S,p[1]*S) for p in stem],fill=rgb(PINE*.8),width=3*S,joint='curve')
for k in range(5,N-1,2):
    t=k/N;px_,py_=stem[k];tx=stem[k+1][0]-stem[k-1][0];ty=stem[k+1][1]-stem[k-1][1];L=np.hypot(tx,ty);tx/=L;ty/=L
    leaf=(t-.2)/.8
    if leaf<=0:continue  # bare stalk below the blade
    size=150*leaf**.45*(1-leaf)**.85
    for side in (-1,1):
        nx,ny=-ty*side,tx*side;ex=px_+nx*size+tx*size*.38;ey=py_+ny*size+ty*size*.38
        wdt=max(2.2,size*.13)
        d.polygon([(px_*S,py_*S),((px_+nx*size*.5+tx*(size*.19+wdt))*S,(py_+ny*size*.5+ty*(size*.19+wdt))*S),(ex*S,ey*S),
                   ((px_+nx*size*.5+tx*(size*.19-wdt))*S,(py_+ny*size*.5+ty*(size*.19-wdt))*S)],fill=rgb(PINE*(.92+.2*side*.5+.1*np.sin(k))))
for k in range(3):d.line([((x0+w*.36+k*4)*S,(y0+h*.905+k*7)*S),((x0+w*(.64-.05*k))*S,(y0+h*.905+k*7)*S)],fill=rgb(hexrgb('#8a7d63')),width=S)
# Print 3 (320,512 256x256): three pines and a low sun, two inks.
x0,y0,w,h=320,512,256,256
d.rectangle(box(x0,y0,w,h),fill=rgb(PAPER))
d.rectangle(box(x0+30,y0+30,w-60,h-60),fill=rgb(hexrgb('#d8c296')))
d.ellipse(box(x0+w*.5-52,y0+h*.5-46,104,104),fill=rgb(hexrgb('#b5532f')))
for bx,hh in [(.33,.52),(.5,.66),(.69,.45)]:
    bx=x0+w*bx;by=y0+h-30;hh*=h
    for j in range(5):
        ww=hh*(.26-.042*j);ty=by-hh*(.14+.17*j)
        d.polygon([((bx-ww)*S,ty*S),((bx+ww)*S,ty*S),(bx*S,(ty-hh*.26)*S)],fill=rgb(INDIGO))
    d.rectangle([(bx-2.5)*S,(by-hh*.15)*S,(bx+2.5)*S,by*S],fill=rgb(INDIGO))
d.rectangle(box(x0+30,y0+30,w-60,h-60),outline=rgb(INDIGO),width=2*S)
# Clock face (576,512 192x192): cream enamel, twelve ticks, hands at ten past ten.
x0,y0,w=576,512,192;cx,cy=(x0+w/2)*S,(y0+w/2)*S
d.rectangle(box(x0,y0,w,w),fill=rgb(hexrgb('#4a3a2c')))
d.ellipse(box(x0+6,y0+6,w-12,w-12),fill=rgb(hexrgb('#ebe2c9')))
for k in range(12):
    a=k*np.pi/6;r0,r1=(w*.36)*S,(w*.43)*S
    d.line([(cx+np.sin(a)*r0,cy-np.cos(a)*r0),(cx+np.sin(a)*r1,cy-np.cos(a)*r1)],fill=(40,38,34),width=(4 if k%3==0 else 2)*S)
for a,r,wd in [(-np.pi/3,.24,5),(np.pi/3,.34,3)]:
    d.line([(cx,cy),(cx+np.sin(a)*w*r*S,cy-np.cos(a)*w*r*S)],fill=(40,38,34),width=wd*S)
d.ellipse([cx-5*S,cy-5*S,cx+5*S,cy+5*S],fill=(40,38,34))
# Print 4 (768,512 256x512): birch trunks, tall, three inks.
x0,y0,w,h=768,512,256,512
d.rectangle(box(x0,y0,w,h),fill=rgb(PAPER))
ix,iy,iw,ih=x0+28,y0+30,w-56,h-60
d.rectangle(box(ix,iy,iw,ih),fill=rgb(hexrgb('#5f7d7c')))
d.ellipse(box(ix+iw*.56,iy+ih*.1,58,58),fill=rgb(hexrgb('#d8c296')))
rb=np.random.default_rng(12)
for cx,tw in [(.16,.085),(.36,.13),(.62,.07),(.84,.11)]:
    tx=ix+iw*cx;tw*=iw;lean=rb.uniform(-6,6)
    d.polygon([((tx-tw/2)*S,(iy+ih)*S),((tx+tw/2)*S,(iy+ih)*S),((tx+lean+tw*.42)*S,iy*S),((tx+lean-tw*.42)*S,iy*S)],fill=rgb(hexrgb('#e9e0c8')))
    for k in range(11):  # bark marks: short dark dashes that taper
        my=iy+ih*rb.uniform(.04,.96);ml=tw*rb.uniform(.25,.6);side=rb.choice([-1,1]);mx=tx+lean*(1-(my-iy)/ih)+side*tw*.5*.9
        d.polygon([(mx*S,(my-3)*S),((mx-side*ml)*S,my*S),(mx*S,(my+3)*S)],fill=rgb(hexrgb('#1d2a2c')))
d.rectangle(box(ix,iy+ih-ih*.07,iw,ih*.07),fill=rgb(hexrgb('#283547')))
d.rectangle(box(ix,iy,iw,ih),outline=rgb(hexrgb('#4a4336')),width=S)
sheet=sheet.resize((1024,1024),Image.LANCZOS);sheet.paste(plaid,(0,0))
grain=np.random.default_rng(9).normal(0,2.2,(1024,1024,1));grain[:512,:512]=0
Image.fromarray(np.uint8(np.clip(np.asarray(sheet,dtype=float)+grain,0,255))).save(OUT/'prints-color.png')
print('Saved the dressing rug and print sheet')
