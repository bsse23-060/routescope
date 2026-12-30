import {dijkstra, neighbors} from './routing.mjs';

/**
 * Index all minimum-cost routes without enumerating them. Positive integer link
 * costs force each eligible hop strictly closer to the destination, so its
 * suffix routes can be counted once and reused. At <=18 routers even a complete
 * ordered shortest-path DAG has at most 2^16 routes for an endpoint pair.
 */
export function indexShortestRoutes(nodes, links, source, target) {
  const graph = neighbors(nodes, links);
  if (!Object.hasOwn(graph, source) || !Object.hasOwn(graph, target)) {
    throw Error('Choose existing source and destination routers.');
  }
  const {dist} = dijkstra(nodes, links, target);
  const choices = new Map(), count = new Map();
  for (const id of Object.keys(graph).sort((a,b) => dist[a] - dist[b])) {
    const edges = Number.isFinite(dist[id])
      ? graph[id].filter(({to, cost}) => dist[id] === cost + dist[to])
          .sort((a,b) => a.to < b.to ? -1 : a.to > b.to ? 1 : 0)
      : [];
    choices.set(id, edges);
    count.set(id, id === target ? 1 : edges.reduce((n,{to}) => n + count.get(to), 0));
  }

  const total = count.get(source);
  function routeAt(ordinal) {
    if (!Number.isSafeInteger(ordinal) || ordinal < 1 || ordinal > total) {
      throw RangeError('Route number must be between 1 and ' + total + '.');
    }
    const routers = [source], costs = [];
    let id = source;
    while (id !== target) {
      const edge = choices.get(id).find(({to}) => {
        const block = count.get(to);
        if (ordinal <= block) return true;
        ordinal -= block;
        return false;
      });
      id = edge.to;
      routers.push(id);
      costs.push(edge.cost);
    }
    return {routers, costs};
  }
  return {cost:dist[source], total, routeAt,
    firstHops:choices.get(source).map(({to}) => ({router:to, routes:count.get(to)}))};
}
