"""Convert the Mysuru wards KML to GeoJSON (stdlib only, no GDAL).
Usage: python kml_to_geojson.py "datasets/Mysuru Wards Map.kml" wards.geojson
"""
import json
import sys
import xml.etree.ElementTree as ET

NS = {"k": "http://www.opengis.net/kml/2.2"}


def ring(text):
    pts = []
    for tok in text.split():
        lon, lat = tok.split(",")[:2]
        pts.append([float(lon), float(lat)])
    if pts and pts[0] != pts[-1]:
        pts.append(pts[0])
    return pts


def main(src, dst):
    root = ET.parse(src).getroot()
    features = []
    for pm in root.iter("{%s}Placemark" % NS["k"]):
        props = {sd.get("name"): (sd.text or "").strip() for sd in pm.iter("{%s}SimpleData" % NS["k"])}
        props = {
            "ward_no": int(props["KGISWardNo"]),
            "name": " ".join(props["KGISWardName"].split()),  # tidy stray whitespace; XML parser already decoded &amp;
            "KGISWardName": " ".join(props["KGISWardName"].split()),
            "KGISWardCode": props["KGISWardCode"],
            "LGD_WardCode": props["LGD_WardCode"],
        }
        polys = []
        for poly in pm.iter("{%s}Polygon" % NS["k"]):
            rings = [ring(poly.find("k:outerBoundaryIs/k:LinearRing/k:coordinates", NS).text)]
            for inner in poly.findall("k:innerBoundaryIs/k:LinearRing/k:coordinates", NS):
                rings.append(ring(inner.text))
            polys.append(rings)
        geom = {"type": "Polygon", "coordinates": polys[0]} if len(polys) == 1 else {"type": "MultiPolygon", "coordinates": polys}
        features.append({"type": "Feature", "properties": props, "geometry": geom})
    features.sort(key=lambda f: f["properties"]["ward_no"])
    json.dump({"type": "FeatureCollection", "features": features}, open(dst, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"Wrote {len(features)} wards to {dst}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(*sys.argv[1:])