import {network} from './paths.mjs';
import {solve} from './route.mjs';
self.onmessage = ({data:{park,start,wish,limit}}) => {
  try {
    const graph=network(park,start);
    if (!graph) return postMessage({error:'noPaths'});
    const routes = solve(graph,wish,limit);
    postMessage({routes,start:graph.start,offset:graph.offset});
  } catch {
    postMessage({error:'failed'});
  }
};

