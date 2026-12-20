"""Build db/seed.sql from app/data/*.json.  Usage: python3 db/make_seed.py app/data db/seed.sql"""
import json, sys, os
d = sys.argv[1]; out = sys.argv[2]
def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, list): return "array[" + ",".join(q(x) for x in v) + "]::text[]" if v else "'{}'"
    return "'" + str(v).replace("'", "''") + "'"
L = json.load(open(os.path.join(d, "locations.json")))
V = json.load(open(os.path.join(d, "vehicles.json")))
lines = ["-- Generated from data/*.json by make_seed.py. Re-run instead of editing by hand.", "begin;"]
for l in L:
    lines.append("insert into locations (id,name,short_name,kind,address,lat,lng,radius_m,market_day,notes) values (%s) on conflict (id) do update set name=excluded.name, short_name=excluded.short_name, address=excluded.address, lat=excluded.lat, lng=excluded.lng, radius_m=excluded.radius_m, market_day=excluded.market_day, notes=excluded.notes;" % ",".join(q(x) for x in [l["id"], l["name"], l.get("short_name"), l["kind"], l.get("address"), l.get("lat"), l.get("lng"), l.get("radius_m", 300), l.get("day"), l.get("notes")]))
for v in V:
    lines.append("insert into vehicles (id,name,type,owner_group,roles,capacity,capacity_markets,capacity_estimated,walk_in,has_trailer,notes) values (%s) on conflict (id) do update set name=excluded.name, type=excluded.type, roles=excluded.roles, capacity=excluded.capacity, capacity_markets=excluded.capacity_markets, capacity_estimated=excluded.capacity_estimated, walk_in=excluded.walk_in, has_trailer=excluded.has_trailer, notes=excluded.notes;" % ",".join(q(x) for x in [v["id"], v["name"], v["type"], v["owner_group"], v["roles"], v["capacity"], v.get("capacity_markets"), v.get("capacity_estimated", False), v.get("walk_in", False), v.get("has_trailer", False), v.get("notes")]))
lines.append("commit;")
open(out, "w").write("\n".join(lines) + "\n")
print(len(L), "locations", len(V), "vehicles")
