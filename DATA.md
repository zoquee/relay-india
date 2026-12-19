# Bengaluru data notes

The default network is a planning exercise. It uses three market reference points and five historical government canteen locations. Their role as potential pickup or delivery sites is illustrative. No site has agreed to donate or receive food through this project. No inventory or demand figures were obtained from these sites. The model does not verify opening hours, food quality or recipient acceptance.

## Five canteens

The [Bengaluru Open Data Portal](https://opendata.benscl.com/?q=dataset/list-indira-canteens-bengaluru/resource/316bf254-12c4-41fb-bce5-e860bba5c41e) lists the [Bengaluru Smart City spreadsheet](https://opendata.benscl.com/sites/default/files/Indira%20Canteen%20Details2.xlsx) dated 22 August 2023. Its SHA-256 digest is C9877DC3F5DFF6E4839AC8A728DBA5502C962EDC76328CB91A1E056C5466BA4E. The first sheet's S No field matches the record field in public/india.json. The coordinates are rounded to six decimal places and the address text is shortened for display. The selected records give useful geographic coverage in a compact demonstration. This is a curated subset, with no attempt to estimate citywide demand.

| S No | Display label | Ward in the source |
| --- | --- | --- |
| 50 | Malleshwaram | 77 |
| 36 | Domlur | 112 |
| 47 | Azad Nagar | 141 |
| 98 | Jayanagar | 153 |
| 81 | Adugodi | 147 |

## Three pickup references

- [KR Market](https://mapcarta.com/W23494413) and [Russell Market](https://mapcarta.com/W36913441) use the representative points displayed by Mapcarta for [way 23494413](https://www.openstreetmap.org/way/23494413) and [way 36913441](https://www.openstreetmap.org/way/36913441). Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- [Madivala Market](https://mapcarta.com/25736606) is a locality from [GeoNames 6695464](https://www.geonames.org/6695464/madivala-market.html), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Its point indicates the general area. Obtain a precise loading location from a participating vendor.

The three market listings lack a common observation date. Their source dates remain null. All coordinates use decimal degrees in latitude, longitude order. Confirm exact meeting points and current permissions independently before using a plan.
