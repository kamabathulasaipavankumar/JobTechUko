#!/usr/bin/env bash
# Turns the raw landing demo recording (e2e/demo-video.video.spec.ts) into the
# files the hero embeds: demo.webm (VP9), demo.mp4 (H.264) and demo-poster.webp,
# each at most 3 MB, 1280x800, no audio, 20-30 s. CI only (job `demo-video`).
#
#   bash scripts/encode-demo-video.sh <dir>   # reads <dir>/raw.webm + timing.json, writes <dir>/landing/
set -euo pipefail

dir=${1:?usage: encode-demo-video.sh <dir>}
raw="$dir/raw.webm"
outdir="$dir/landing"
max=$((3 * 1024 * 1024))
mkdir -p "$outdir"

command -v ffmpeg >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg; }

# Trim to the recorded flow; speed it up only if it runs past 30 s.
read -r start length speed < <(node -e '
  const t = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  const length = t.end - t.start;
  const speed = length > 30 ? length / 28 : 1;
  console.log(t.start.toFixed(2), length.toFixed(2), speed.toFixed(4));
' "$dir/timing.json")
filters="setpts=PTS/$speed,fps=25,scale=1280:800:flags=lanczos,format=yuv420p"
echo "Flow: ${length}s from ${start}s; speed x${speed}"
node -e "process.exit(+process.argv[1] < 20 ? 1 : 0)" "$length" || echo "::warning::The recorded flow is under 20 s (${length}s)"

size() { stat -c %s "$1"; }

for crf in 38 42 46 50; do
  ffmpeg -loglevel error -y -ss "$start" -t "$length" -i "$raw" -an -vf "$filters" \
    -c:v libvpx-vp9 -b:v 0 -crf "$crf" -row-mt 1 -deadline good -cpu-used 2 "$outdir/demo.webm"
  [ "$(size "$outdir/demo.webm")" -le "$max" ] && break
done

for crf in 28 32 36 40; do
  ffmpeg -loglevel error -y -i "$outdir/demo.webm" -an -c:v libx264 -preset slow -crf "$crf" \
    -pix_fmt yuv420p -movflags +faststart "$outdir/demo.mp4"
  [ "$(size "$outdir/demo.mp4")" -le "$max" ] && break
done

# The poster is the first frame the video shows, so play doesn't jump.
ffmpeg -loglevel error -y -ss 0.2 -i "$outdir/demo.webm" -frames:v 1 -c:v libwebp -quality 80 "$outdir/demo-poster.webp"

report="$outdir/report.txt"
: > "$report"
for f in demo.webm demo.mp4 demo-poster.webp; do
  bytes=$(size "$outdir/$f")
  duration=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$outdir/$f" 2>/dev/null || true)
  dims=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=s=x:p=0 "$outdir/$f")
  echo "$f: $bytes bytes, ${dims}, duration ${duration:-n/a}" | tee -a "$report"
  [ "$bytes" -le "$max" ] || { echo "::error::$f is over 3 MB"; exit 1; }
done
[ -n "${GITHUB_STEP_SUMMARY:-}" ] && { echo '```'; cat "$report"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
exit 0
