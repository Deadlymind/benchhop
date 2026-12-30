import assert from 'node:assert/strict';
import {readPark,plane,network} from '../src/paths.mjs';
import {solve} from '../src/route.mjs';

for (const lat of [-37,0,38,51,74]) {
  const projection=plane([lat-.005,10,lat+.005,10.01]);
  const pt=projection.coords;
  const square={type:'way',id:1,tags:{highway:'footway'},nodes:[1,2,3,4,1],
    geometry:[[0,0],[110,0],[110,110],[0,110],[0,0]].map(pt)};
  const seat=(x,y,id)=>({type:'node',id,...pt([x,y]),tags:{amenity:'bench'}});
  const route=obstacles=>solve(network(readPark({elements:[
    square,seat(110,0,5),seat(115,110,6),seat(0,110,7),...obstacles
  ]},projection),[0,0]),450,120)[0];
  assert.equal(route([]).rests[1].id,6);
  for(const tags of [{natural:'water'},{waterway:'stream'},{barrier:'fence'},{barrier:'wall'}]){
    const area=!!tags.natural;
    const obstacle={type:'way',id:10,tags,nodes:area?[20,21,22,23,20]:[20,21],
      geometry:[[111,-12],[111,130],[114,130],[114,-12],[111,-12]].slice(0,area?5:2).map(pt)};
    const result=route([obstacle]);
    assert(!result.rests.some(s=>s.id===6),'5 m detour crossed '+JSON.stringify(tags)+' at '+lat);
    assert(result.proposed);
  }
}
console.log('5 clear paths and 20 blocked detours passed');
