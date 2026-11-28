var Q=new URLSearchParams(location.search),T=Q.get('t')||'pink';if(['antique','pink','xmas'].indexOf(T)<0)T='pink';document.documentElement.dataset.t=T;
var IC={antique:{clock:'watch',stamp:'brooch',goal:'key',dday:'letter',cal:'roses'},pink:{clock:'clock',stamp:'bow',goal:'perfume',dday:'letter',cal:'gift'},xmas:{clock:'clock',stamp:'gingerbread',goal:'candycane',dday:'gift',cal:'wreath'}}[T];
function ic(n){return '../assets/'+T+'/icon_'+n+'.png'}
var MON=['January','February','March','April','May','June','July','August','September','October','November','December'],DOW=['SUN','MON','TUE','WED','THU','FRI','SAT'];
function now(){var f=Q.get('fix');return f?new Date(f):new Date()}
function shell(inner,stk){document.body.innerHTML='<div class="card"><div class="fr"><div class="in">'+inner+'</div>'+(stk||'')+'</div></div>'}
function sticker(n,css){return '<img class="stk" src="'+ic(n)+'" style="'+css+'" alt="">'}
