set -e
W=${WORK:-/tmp/fluss-video}; G=$W
F=$W/frames
O=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p $O
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i $F/f%05d.png -c:v libx264 -preset slow -tune animation -crf 17 -pix_fmt yuv420p -profile:v high -level 4.2 -g 60 -bf 2 -an $G/video_only.mp4
M=$(ffmpeg -hide_banner -i $G/audio.wav -af loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
echo "$M" > $G/loud1.json
I=$(echo "$M" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['input_i'],d['input_tp'],d['input_lra'],d['input_thresh'],d['target_offset'])")
set -- $I
ffmpeg -hide_banner -loglevel error -y -i $G/audio.wav -af loudnorm=I=-16:TP=-1.5:LRA=11:measured_I=$1:measured_TP=$2:measured_LRA=$3:measured_thresh=$4:offset=$5:linear=true:print_format=summary -ar 48000 $G/audio_norm.wav
ffmpeg -hide_banner -loglevel error -y -i $G/video_only.mp4 -i $G/audio_norm.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart -shortest $O/ein-fluss-aus-ideen.mp4
ffmpeg -hide_banner -loglevel error -y -i $G/thumb_full.png -vf scale=1280:720:flags=lanczos -q:v 2 $O/vorschaubild.jpg
echo "measured: $I"
