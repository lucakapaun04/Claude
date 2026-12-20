# Hugging Face WikiArt paintings, batch 4: credits

Source dataset: [`huggan/wikiart`](https://huggingface.co/datasets/huggan/wikiart) on Hugging Face (images from WikiArt.org). Rows were located by scanning the label columns (artist, genre, style) of all 72 parquet shards. Candidate rows were previewed as contact sheets, and then only the parquet data pages holding the chosen rows were fetched, using HTTP range requests. Nothing here repeats a row already used in `sources/hf_paintings/`, `sources/hf_paintings2/` or `sources/hf_paintings3/`, and other versions of compositions already used there were skipped (for example a second copy of the Murillo Madonna in `hf_paintings`, Memling's Nieuwenhove Madonna, Rembrandt's Simeon and Rubens' Virgin adoring the Child).

**Titles:** the dataset has no title or date labels, only artist, genre and style class labels. Every title below was identified by eye and is marked "(identified)". Years are given only where the identification is fairly confident. The artist comes from the dataset's artist label.

**Rights:** every artist died before 1900, so all of these works are public domain. Faithful 2D reproductions of PD paintings are generally treated as PD too (e.g. in the US). Note that the dataset card itself says "license: unknown" and "non-commercial research purpose" for the collection as a whole.

**Content rules applied:** no image shows a bare female breast or genitals, and there is no nursing Madonna. Paintings that broke this rule were skipped, or cropped so that the nudity is fully out of frame (noted per file). Extremely gory works were skipped.

**Format:** JPEG quality 93, at the dataset's native resolution (the dataset scales each image so its short side is about 1382 px). Frames, scan margins and caption banners were cropped off. Where an arched panel's top could not simply be cropped away, the corners outside the arch were filled with a smooth continuation of the painting's own edge colours ("arch corners filled").

| Theme | File | Size (px) | Artist | Title | Year | Status | Dataset row |
|---|---|---|---|---|---|---|---|
| life | `life/p_durer_madonna_pear_slice.jpg` | 1382×1838 | Albrecht Dürer | Madonna with the Pear Slice (Virgin and Child, Vienna) (identified) | 1512 | public domain (artist d. 1528) | shard 3, row 925 |
| life | `life/p_durer_virgin_child_pear.jpg` | 1382×1887 | Albrecht Dürer | Virgin and Child holding a pear (half-length; probably the Uffizi Madonna with the Pear) (identified) | 1526 | public domain (artist d. 1528) | shard 6, row 897 |
| life | `life/p_durer_st_anne_sleeping_child.jpg` | 1382×1658 | Albrecht Dürer | St Anne with the Virgin and the sleeping Christ Child (Met, New York) (identified) | 1519 | public domain (artist d. 1528) | shard 16, row 50 |
| life | `life/p_durer_christ_child_salvator.jpg` | 1382×1739 | Albrecht Dürer | The Christ Child as Salvator Mundi (miniature on parchment) (identified) | 1493 | public domain (artist d. 1528) | shard 16, row 61 |
| life | `life/p_durer_madonna_carnation.jpg` | 1382×1828 | Albrecht Dürer | Madonna with the Carnation (Munich) (identified) | 1516 | public domain (artist d. 1528) | shard 5, row 373 |
| life | `life/p_durer_visitation.jpg` | 1382×2258 | Albrecht Dürer | The Visitation (Life of the Virgin woodcut) (identified) | c. 1503–04 | public domain (artist d. 1528) | shard 15, row 1034 |
| life | `life/p_durer_virgin_adoring_child.jpg` | 1382×1743 | Albrecht Dürer | The Virgin adoring the sleeping Child (Dresden Altarpiece centre panel) (identified) | c. 1496 | public domain (artist d. 1528) | shard 2, row 758 |
| life | `life/p_durer_adoration_magi_mary_child.jpg` | 1382×1819 | Albrecht Dürer | Mary with the Child receiving the Magi (Adoration panel, detail) (identified) | unknown | public domain (artist d. 1528) | shard 16, row 25 |
| life | `life/p_raphael_small_cowper_madonna.jpg` | 1382×1851 | Raphael | The Small Cowper Madonna (identified) | c. 1505 | public domain (artist d. 1520) | shard 29, row 338 |
| life | `life/p_raphael_madonna_loreto.jpg` | 1382×1857 | Raphael | Madonna of Loreto (Madonna del Velo: Mary lifting the veil over the Child) (identified) | c. 1509–10 | public domain (artist d. 1520) | shard 25, row 382 |
| life | `life/p_raphael_virgin_veil_sleeping_child.jpg` | 1382×1948 | Raphael | Virgin with the Veil / Madonna of the Blue Diadem (sleeping Child, Louvre) (identified) | c. 1510–12 | public domain (artist d. 1520) | shard 49, row 554 |
| life | `life/p_raphael_madonna_del_prato.jpg` | 1382×1744 | Raphael | Madonna del Prato (Madonna of the Meadow) (identified) | 1505–06 | public domain (artist d. 1520) | shard 28, row 720 |
| life | `life/p_raphael_belle_jardiniere.jpg` | 1382×1703 | Raphael | La Belle Jardinière (identified); top arch cropped off | 1507 | public domain (artist d. 1520) | shard 21, row 384 |
| life | `life/p_murillo_virgin_child_red.jpg` | 1382×2197 | Bartolomé Esteban Murillo | Virgin and Child (Mary in red, Child on her lap) (identified) | unknown | public domain (artist d. 1682) | shard 46, row 964 |
| life | `life/p_murillo_virgin_embracing_child.jpg` | 1382×1664 | Bartolomé Esteban Murillo | Virgin and Child (cheek to cheek) (identified) | unknown | public domain (artist d. 1682) | shard 17, row 1062 |
| life | `life/p_murillo_virgin_sleeping_child_angels.jpg` | 1382×1837 | Bartolomé Esteban Murillo | The Virgin swaddling the sleeping Child, with angels (identified) | unknown | public domain (artist d. 1682) | shard 20, row 342 |
| life | `life/p_murillo_holy_family_st_john.jpg` | 1382×1708 | Bartolomé Esteban Murillo | The Holy Family with the Infant St John (Joseph at the workbench) (identified) | unknown | public domain (artist d. 1682) | shard 28, row 516 |
| life | `life/p_murillo_two_trinities.jpg` | 1382×1727 | Bartolomé Esteban Murillo | The Two Trinities (Pedroso Madonna) (identified) | c. 1675–82 | public domain (artist d. 1682) | shard 29, row 1019 |
| life | `life/p_murillo_infant_st_john_lamb.jpg` | 1382×1644 | Bartolomé Esteban Murillo | The Infant St John the Baptist with the Lamb (identified) | unknown | public domain (artist d. 1682) | shard 50, row 396 |
| life | `life/p_murillo_good_shepherd_child.jpg` | 1382×1733 | Bartolomé Esteban Murillo | The Good Shepherd (Christ as a child with a lamb) (identified) | c. 1660 | public domain (artist d. 1682) | shard 40, row 403 |
| life | `life/p_murillo_st_rose_christ_child.jpg` | 1382×2011 | Bartolomé Esteban Murillo | St Rose of Lima with the Christ Child (identified) | c. 1670 | public domain (artist d. 1682) | shard 38, row 92 |
| life | `life/p_murillo_st_anthony_christ_child.jpg` | 1336×2043 | Bartolomé Esteban Murillo | St Anthony of Padua with the Christ Child (identified); gilt frame cropped off | unknown | public domain (artist d. 1682) | shard 36, row 976 |
| life | `life/p_vandyck_child_yellow_dress.jpg` | 1382×2028 | Anthony van Dyck | Portrait of a small child in a yellow dress (identified) | unknown | public domain (artist d. 1641) | shard 27, row 501 |
| life | `life/p_vandyck_family_portrait_baby.jpg` | 1382×1892 | Anthony van Dyck | Family Portrait (couple with their baby; Hermitage) (identified) | c. 1621 | public domain (artist d. 1641) | shard 30, row 13 |
| life | `life/p_vandyck_lady_with_child.jpg` | 1382×1957 | Anthony van Dyck | Portrait of a lady with her small daughter (identified) | unknown | public domain (artist d. 1641) | shard 56, row 522 |
| life | `life/p_reynolds_infant_st_john.jpg` | 1382×1772 | Joshua Reynolds | The Infant St John the Baptist (identified) | unknown | public domain (artist d. 1792) | shard 27, row 239 |
| life | `life/p_reynolds_miss_bowles.jpg` | 1382×1794 | Joshua Reynolds | Miss Jane Bowles with her Dog (identified) | 1775 | public domain (artist d. 1792) | shard 27, row 105 |
| life | `life/p_reynolds_infant_samuel.jpg` | 1382×1778 | Joshua Reynolds | The Infant Samuel (kneeling in prayer) (identified) | c. 1776 | public domain (artist d. 1792) | shard 49, row 381 |
| life | `life/p_reynolds_heads_of_angels.jpg` | 1382×1724 | Joshua Reynolds | Heads of Angels (Frances Isabella Ker Gordon) (identified) | 1786–87 | public domain (artist d. 1792) | shard 44, row 440 |
| life | `life/p_reynolds_mother_baby.jpg` | 1382×1677 | Joshua Reynolds | Portrait of a young mother holding her baby (identified) | unknown | public domain (artist d. 1792) | shard 26, row 547 |
| life | `life/p_reynolds_lady_caroline_winter.jpg` | 1382×1764 | Joshua Reynolds | Lady Caroline Scott as "Winter" (identified) | 1777 | public domain (artist d. 1792) | shard 30, row 9 |
| life | `life/p_rubens_holy_family_cradle.jpg` | 1382×1784 | Peter Paul Rubens | The Holy Family with the Child in a wicker cradle (with St Anne) (identified) | unknown | public domain (artist d. 1640) | shard 20, row 275 |
| life | `life/p_jordaens_adoration_shepherds.jpg` | 1382×1888 | Jacob Jordaens | The Adoration of the Shepherds (candlelit) (identified) | unknown | public domain (artist d. 1678) | shard 27, row 740 |
| life | `life/p_rembrandt_simeon_anna_temple.jpg` | 1382×1768 | Rembrandt van Rijn | Simeon and Anna in the Temple (Presentation; Hamburg) (identified) | c. 1627 | public domain (artist d. 1669) | shard 5, row 182 |
| life | `life/p_rembrandt_adoration_shepherds.jpg` | 1382×1698 | Rembrandt van Rijn | The Adoration of the Shepherds (Munich) (identified) | 1646 | public domain (artist d. 1669) | shard 1, row 65 |
| life | `life/p_elgreco_adoration_shepherds.jpg` | 1382×2039 | El Greco | The Adoration of the Shepherds (Prado) (identified) | 1612–14 | public domain (artist d. 1614) | shard 20, row 564 |
| life | `life/p_fraangelico_presentation_temple.jpg` | 1306×1425 | Fra Angelico | The Presentation in the Temple (fresco, San Marco, Florence) (identified); arched top and wall cropped off | c. 1440–41 | public domain (artist d. 1455) | shard 49, row 740 |
| life | `life/p_perugino_adoration_child.jpg` | 1382×1671 | Pietro Perugino | The Adoration of the Child (Mary kneeling with two women) (identified) | unknown | public domain (artist d. 1523) | shard 41, row 583 |
| life | `life/p_perugino_nativity_angels.jpg` | 1382×2072 | Pietro Perugino | The Nativity / Adoration of the Child with angels (identified); top arch cropped off | unknown | public domain (artist d. 1523) | shard 43, row 160 |
| life | `life/p_holbein_edward_vi_child.jpg` | 1382×1560 | Hans Holbein the Younger | Edward VI as a Child (identified); inscription tablet cropped off | c. 1538 | public domain (artist d. 1543) | shard 39, row 996 |
| life | `life/p_holbein_wife_and_children.jpg` | 1382×1721 | Hans Holbein the Younger | The Artist's Wife and Two Children (identified) | 1528 | public domain (artist d. 1543) | shard 55, row 846 |
| life | `life/p_leonardo_benois_madonna.jpg` | 1382×1906 | Leonardo da Vinci | The Benois Madonna (Madonna with a Flower) (identified); top of arch cropped, arch corners filled | c. 1478 | public domain (artist d. 1519) | shard 28, row 637 |
| life | `life/p_cranach_rest_flight_angels.jpg` | 1382×1859 | Lucas Cranach the Elder | Rest on the Flight into Egypt (with child angels) (identified) | 1504 | public domain (artist d. 1553) | shard 38, row 1072 |
| life | `life/p_cranach_christ_blessing_children.jpg` | 1382×1813 | Lucas Cranach the Elder | Christ Blessing the Children (Let the children come to me) (identified) | c. 1537–40 | public domain (artist d. 1553) | shard 45, row 148 |
| life | `life/p_memling_presentation_temple.jpg` | 1382×1692 | Hans Memling | The Presentation in the Temple (attributed per dataset label) (identified) | unknown | public domain (artist d. 1494) | shard 36, row 959 |
