#!/bin/zsh
# The live training page. Fetches the numbers from the training machine every few seconds and serves them on this computer only.
#   tools/photo/watch.sh start HOST:FOLDER WORK_DIR [PORT]     then open http://127.0.0.1:PORT
#   tools/photo/watch.sh stop WORK_DIR
here=${0:A:h}
case $1 in
  start)
    from=$2; work=$3; port=${4:-3161}; mkdir -p $work/data; cp $here/watch.html $work/index.html
    [ -f $work/pids ] && { echo "already started, see $work/pids"; exit 1; }
    # One connection, kept open. The loop ends by itself after 12 hours.
    nohup zsh -c 'ssh_="ssh -o BatchMode=yes -o ConnectTimeout=8 -o ControlMaster=auto -o ControlPath=$TMPDIR/hw-watch -o ControlPersist=60"; end=$((SECONDS + 43200)); while [ $SECONDS -lt $end ]; do rsync -az -e "$ssh_" "$1/" "$2/data/" ; sleep 4; done' watch $from $work > $work/sync.log 2>&1 < /dev/null &
    echo $! > $work/pids
    nohup python3 -I -m http.server $port --bind 127.0.0.1 --directory $work > $work/server.log 2>&1 < /dev/null &
    echo $! >> $work/pids
    echo "http://127.0.0.1:$port";;
  stop)
    for p in $(cat $2/pids); do kill $p; done; rm $2/pids;;
esac
