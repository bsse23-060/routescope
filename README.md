# RouteScope

**[Live interactive demo](https://bsse23-060.github.io/routescope/)** · [GitHub repository](https://github.com/bsse23-060/routescope/)

**A visual routing-protocol experiment workbench.** Compare link-state shortest paths with synchronous Bellman–Ford distance vectors. Build a topology, change a weight, fail a link, and observe routing convergence. Everything runs in-browser, without a network service or runtime dependencies.

![RouteScope desktop workbench](docs/workbench.png)

[Failure-loop screenshot](docs/failure.png) · [Mobile layout](docs/mobile.png)

## Live demo

The root directory is a self-contained static site (GitHub Pages compatible). Start locally with `npm start`, then open http://127.0.0.1:4174.

## Experiment workflow

1. Select one of the five topology presets and source/destination routers.
2. Toggle between **Link-state / Dijkstra** and **Distance-vector / BF**. Step, scrub, or autoplay computed frames.
3. Drag router locations, add a router or connection, edit a connection's positive integer cost, or fail/restore a connection.
4. Use **Run count-to-infinity demo** to disconnect B–C in a three-router corridor while preserving old distance advertisements. Observe A and B temporarily forwarding toward each other before routes become unreachable under the infinity cap.
5. Enable **split horizon with poison reverse** and repeat the same failure. The matched comparison computes both policies on an identical fixture; the checkbox controls the actual playback. Stale finite advertisements are explicitly labeled when the next-hop chain traverses a failed or removed link or its physical cost disagrees. The selected DV route explains the first blocking link or cost mismatch, and the routing table reports each destination’s actual forwarding status independently of advertised-cost agreement. An advertised cycle counts as a forwarding loop only if every link in its traced path remains active.
6. Inspect the route table, final-cost agreement and distance-vector update chart. Export the experiment (topology, complete traces and advertised paths) as JSON. Unreachable costs are serialized as the string `"Infinity"`.

### Inspect all equally short routes

The **Equal-cost route explorer** beside the telemetry reads the active topology, not the displayed DV round. On Metro, A → F has two cost-9 paths: A–B–C–E–F and A–C–E–F. Type a route number and press Enter to inspect the hop sequence and sum its link weights. Editing a link or changing endpoints rebuilds the index; rewinding the simulation preserves the inspected route. The route number is a browsing order (by router ID), not a ranking of route quality. Inspecting alternatives does not change the deterministic forwarding path or simulate traffic sharing. The JSON export includes the total, counts by first hop, and the inspected path.

Try the **Polska / SNDlib benchmark**. GDA (Gdansk) → BYD (Bydgoszcz) has two 2-hop paths, via KOL (Kolobrzeg) or WAR (Warsaw). Fail GDA–WAR and only the first remains. This schematic uses the 12-city, 18-link adjacency from [SNDlib's 2005 Polska instance](https://sndlib.put.poznan.pl/polska.overview.action) ([source](https://sndlib.put.poznan.pl/download/sndlib-networks-native/polska.txt); S. Orlowski et al., *SNDlib 1.0 — Survivable Network Design Library*). Each link is assigned a unit cost for this hop-count exercise; no historical costs, traffic, latency or current network state are implied.

Internally, each eligible edge must reduce the remaining distance by its positive weight. Counting suffix paths in this acyclic graph gives the exact total. To inspect an arbitrary path, the explorer skips entire subtrees by their counts rather than listing every route in memory. Tests compare all 144 ordered Polska pairs against independent exhaustive simple-path enumeration and index a worst-case 65,536-route example.

### Restore and explain an experiment

Export your topology as JSON, then use **Restore topology from experiment JSON** to reopen it. The topology, endpoints, simulator, infinity cap, and poison-reverse setting are restored; historical advertisements and route tables are not trusted or restored. The engine recomputes a cold-start solution. Malformed, oversized, or inconsistent files are rejected locally without changing the topology. If a newer topology or simulator edit occurs while a file is being read, the older import is cancelled rather than overwriting that edit. Failed topology edits preserve the selected link and editor state. Select a graph link with Tab and Enter or Space, or use the accessible link dropdown; graph keyboard focus is preserved through redraws.

For a 3-minute demonstration, compare a healthy Metro backbone, then run the B-C failure twice with and without poison reverse. Explain why a neighbor advertising a route whose next hop is the receiving router is poisoned (see [RFC 2453, section 3.4.3](https://www.rfc-editor.org/rfc/rfc2453#section-3.4.3)). This is a model of that mechanism, not the complete RIP protocol.

## Technical architecture

| Component | Purpose |
|---|---|
| `src/routing.mjs` | Pure topology validation, Dijkstra, synchronous Bellman–Ford, path reconstruction and presets |
| `app.mjs` | DOM/SVG graph, inspector, playback, route table and export |
| `scripts/serve.mjs` | Allowlisted local static server on loopback |
| `tests/routing.test.mjs` | Known-path, all-preset equivalence, disconnected graph, warm failure, restoration and validation tests |
| `tests/smoke.py` | Headless-browser interaction test, including mobile width and export |

Dijkstra uses deterministic lexicographic tie breaking and scans unsettled vertices rather than a priority queue: O(V² + E) time for one source. Bellman–Ford distance vectors recompute all destinations at all routers from their neighbors' previous-round advertisements: O(V · E) computation per synchronous round for this undirected graph, plus O(V²) storage per frame. The lab caps topology size at 18 routers and the distance-vector trace at 200 rounds.

Distance-vector rounds count changed entries across all routing tables. The algorithm declares convergence on a round with no changes, including next-hop changes. Directed advertisements count one vector sent over each direction of every active link per round, not packets or bytes. Dijkstra relaxations count examined edges to unsettled destinations. **These units are not comparable timing or bandwidth metrics.**

### Reproduce and test

Node 20+ is sufficient for the application and unit tests:

```bash
npm test
npm start
```

Optional browser integration checks (Python 3.12, Playwright):

```bash
pip install -r requirements-test.txt
python -m playwright install --with-deps chromium
npm start
# In a second terminal:
python tests/smoke.py

# Optional: use an already-installed Chrome browser
# Set PLAYWRIGHT_CHANNEL=chrome before running smoke.py
```

## Reproducible preset results

Computed by the pure engine, starting from empty distance vectors (cost cap 1000).

| Preset | Routers | Active links | A → last router cost | Dijkstra relaxations | DV rounds | Directed advertisements |
|---|---:|---:|---:|---:|---:|---:|
| Metro | 6 | 9 | 9 | 9 | 5 | 90 |
| Corridor | 5 | 4 | 8 | 4 | 5 | 40 |
| Count-to-infinity | 3 | 2 | 2 | 2 | 3 | 12 |
| Campus mesh | 6 | 9 | 7 | 9 | 4 | 72 |

The warm-start failure preset (cap 12) produces A → B → A forwarding loops over rounds 1–9; the vector tables stabilize by round 12. With poison reverse, the identical failure reaches a stable round in 3 rounds (6 directed advertisements) with zero loop rounds, versus 12 rounds (24 advertisements) and 9 loop rounds for plain BF. Poison reverse does not prevent every possible multi-router loop. **[Matched policy comparison screenshot](docs/policy-comparison.png).** All 250 source/destination pairs across the five cold-start presets (including Polska) match Dijkstra costs. The unit test also checks 40 seeded generated graphs with arbitrary disconnections.

## Model limitations

This is an educational model, not a simulator of the full OSPF or RIP protocol. Dijkstra has an instant global view of topology. The distance-vector model omits timers, simple split horizon without poisoning, loss, asymmetric costs, flooding/LSAs, asynchronous advertisements, route preferences, and equal-cost multipath. The configurable infinity cap can intentionally make routes with a cost at or above that threshold unreachable even if link-state finds a path. A high cap may exceed the maximum trace length during failure experiments. A loop warning follows currently advertised next hops, which may briefly reference a failed path or disagree with advertised cost.

## References and design inspiration

- [RFC 2328: OSPF Version 2](https://www.rfc-editor.org/rfc/rfc2328) — link-state protocol background, not a full implementation.
- [RFC 2453: RIP Version 2](https://www.rfc-editor.org/rfc/rfc2453) — distance-vector dynamics and count-to-infinity background.
- [GNS3 documentation](https://docs.gns3.com/) — topology-centric network workbench inspiration only; original branding, interface, engine and fixture topology.
- [Dijkstra's original shortest-path paper (1959)](https://doi.org/10.1007/BF01386390).

Created with AI assistance as a portfolio-oriented educational implementation. Four topologies are original synthetic fixtures; Polska is an attributed historical benchmark. No live production or private user data are used. No independent performance or real-network deployment is claimed.

Remove an existing router using the **Remove router** selector; its incident links are removed in the same edit. If an endpoint disappears, a remaining router is selected, and both routing tables restart cold because the router set has changed. At least one router is required.
