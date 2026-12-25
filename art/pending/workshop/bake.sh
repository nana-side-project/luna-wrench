# bash bake.sh name res spp [extra args]
cd /tmp/claude-0/s/228763410572/scratchpad/workshop; mkdir -p tmp/$1
nice -n 15 blender -b -t ${THREADS:-1} --factory-startup --python-exit-code 1 -P game_workshop.py -- res=$2 spp=$3 out=$PWD/tmp/$1 tmp=$PWD/tmp/$1 "${@:4}" 2>&1 | grep --line-buffered -v "^Fra:\|^Info\|^$" > tmp/$1.log; grep -E "Error|error|assert|TOTAL|WROTE|PACK|CULL|line " tmp/$1.log | tail -20
