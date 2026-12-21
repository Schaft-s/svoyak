import io,sys,warnings
from PIL import Image,ImageOps
Image.MAX_IMAGE_PIXELS=16000000
warnings.simplefilter('error',Image.DecompressionBombWarning)
b=sys.stdin.buffer.read(2100000)
if len(b)>2097152: raise ValueError('too large')
im=Image.open(io.BytesIO(b))
if im.format not in ['JPEG','PNG','WEBP']:raise ValueError('format')
im=ImageOps.exif_transpose(im).convert('RGB');im.thumbnail((1800,1400),Image.Resampling.LANCZOS)
out=io.BytesIO();im.save(out,format='WEBP',quality=90);sys.stdout.buffer.write(out.getvalue())
