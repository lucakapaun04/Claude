# Hugging Face WikiArt paintings, batch 2: credits

Source dataset: [`huggan/wikiart`](https://huggingface.co/datasets/huggan/wikiart) on Hugging Face (images from WikiArt.org). Every image has the genre label `religious_painting`. Rows were located by scanning the label columns of all 72 shards; only the parquet data page holding each chosen row was fetched, using HTTP range requests.

**Titles:** the dataset has no title or date labels, only artist/genre/style class labels. Every title below was identified by eye and is marked "(identified)". Years are given only where the identification is confident. The artist comes from the dataset's artist label.

**Rights:** every artist died before 1900, except Viktor Vasnetsov (d. 1926), whom the brief explicitly allowed. All of these works are public domain. Faithful 2D reproductions of PD paintings are generally treated as PD too (e.g. in the US). Note that the dataset card itself says "license: unknown" and "non-commercial research purpose" for the collection as a whole.

**Format:** JPEG quality 93 at the dataset's native resolution (short side about 1382 px). Doré plates were cropped to remove the caption banners and paper margins, which leaves them 1336–1374 px wide. The Delacroix *Entombment* was trimmed by 14 px to remove a scan border.

**Not in the dataset:** the dataset has only 129 artist classes, and none of them is Georges de La Tour, Honthorst, Caravaggio, Zurbarán, Ribera, Guido Reni, Carl Bloch, Sassoferrato, Philippe de Champaigne, Velázquez, Bouguereau or Gerard David.

**Orientation:** every file is portrait except `p_kramskoy_christ_desert.jpg` (landscape, with Christ centred) and `p_michelangelo_delphic_sibyl.jpg` (nearly square).

| File | Size (px) | Artist | Title | Year | Status | Dataset row |
|---|---|---|---|---|---|---|
| `p_rembrandt_moses_tablets.jpg` | 1382×1699 | Rembrandt van Rijn | Moses with the Tablets of the Law (identified) | 1659 | public domain (artist d. 1669) | shard 0, row 286 |
| `p_rembrandt_head_christ_a.jpg` | 1382×2203 | Rembrandt van Rijn | Head of Christ (identified) | c. 1648–56 | public domain (artist d. 1669) | shard 5, row 57 |
| `p_rembrandt_head_christ_b.jpg` | 1382×1634 | Rembrandt van Rijn | Head of Christ (another version) (identified) | c. 1648–56 | public domain (artist d. 1669) | shard 9, row 243 |
| `p_rembrandt_prodigal_son.jpg` | 1382×1701 | Rembrandt van Rijn | The Return of the Prodigal Son (identified) | c. 1668 | public domain (artist d. 1669) | shard 3, row 539 |
| `p_rembrandt_storm_galilee.jpg` | 1382×1709 | Rembrandt van Rijn | The Storm on the Sea of Galilee (identified) | 1633 | public domain (artist d. 1669) | shard 5, row 244 |
| `p_rembrandt_jeremiah.jpg` | 1382×1680 | Rembrandt van Rijn | Jeremiah Lamenting the Destruction of Jerusalem (identified) | 1630 | public domain (artist d. 1669) | shard 5, row 1038 |
| `p_rembrandt_sacrifice_isaac.jpg` | 1382×2004 | Rembrandt van Rijn | The Sacrifice of Isaac (identified) | 1635 | public domain (artist d. 1669) | shard 4, row 861 |
| `p_rembrandt_simeon_child.jpg` | 1382×1702 | Rembrandt van Rijn | Simeon in the Temple (Simeon with the Christ Child) (identified) | 1669 | public domain (artist d. 1669) | shard 8, row 419 |
| `p_rembrandt_jacob_angel.jpg` | 1382×1634 | Rembrandt van Rijn | Jacob Wrestling with the Angel (identified) | c. 1659 | public domain (artist d. 1669) | shard 9, row 970 |
| `p_rembrandt_matthew_angel.jpg` | 1382×1660 | Rembrandt van Rijn | The Evangelist Matthew Inspired by an Angel (identified) | 1661 | public domain (artist d. 1669) | shard 7, row 82 |
| `p_dore_head_christ_thorns.jpg` | 1382×1884 | Gustave Doré | Head of Christ with the Crown of Thorns (drawing) (identified) | unknown | public domain (artist d. 1883) | shard 13, row 397 |
| `p_dore_darkness_crucifixion.jpg` | 1336×1661 | Gustave Doré | The Darkness at the Crucifixion (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 13, row 412 |
| `p_dore_agony_garden.jpg` | 1345×1678 | Gustave Doré | The Agony in the Garden (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 13, row 390 |
| `p_dore_falling_cross.jpg` | 1339×1653 | Gustave Doré | Jesus Falling Beneath the Cross (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 4, row 28 |
| `p_dore_last_judgment.jpg` | 1344×1677 | Gustave Doré | The Last Judgment (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 13, row 581 |
| `p_dore_pentecost.jpg` | 1374×1743 | Gustave Doré | The Descent of the Spirit / Pentecost (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 9, row 674 |
| `p_kramskoy_christ_desert.jpg` | 1575×1382 | Ivan Kramskoi | Christ in the Desert (identified) | 1872 | public domain (artist d. 1887) | shard 41, row 544 |
| `p_kramskoy_moses_prayer.jpg` | 1382×1802 | Ivan Kramskoi | The Prayer of Moses after the Israelites Crossed the Red Sea (identified) | 1861 | public domain (artist d. 1887) | shard 34, row 1073 |
| `p_vasnetsov_crucifixion.jpg` | 1382×2000 | Viktor Vasnetsov | The Crucifixion (with Mary and St John) (identified) | unknown | public domain (artist d. 1926) | shard 21, row 1024 |
| `p_vasnetsov_virgin_child.jpg` | 1382×1888 | Viktor Vasnetsov | Mother of God with Child (St Volodymyr's Cathedral, Kyiv) (identified) | 1885–96 | public domain (artist d. 1926) | shard 42, row 719 |
| `p_kiprensky_madonna_child.jpg` | 1382×2863 | Orest Kiprensky | Madonna and Child (identified) | unknown | public domain (artist d. 1836) | shard 22, row 198 |
| `p_delacroix_christ_cross.jpg` | 1382×2038 | Eugène Delacroix | Christ on the Cross (identified) | unknown (c. 1846–53) | public domain (artist d. 1863) | shard 25, row 306 |
| `p_delacroix_entombment.jpg` | 1354×1678 | Eugène Delacroix | The Entombment of Christ (identified) | 1848 | public domain (artist d. 1863) | shard 46, row 626 |
| `p_michelangelo_delphic_sibyl.jpg` | 1382×1408 | Michelangelo | The Delphic Sibyl (Sistine Chapel ceiling) (identified) | 1508–12 | public domain (artist d. 1564) | shard 40, row 578 |
| `p_murillo_st_francis_prayer.jpg` | 1382×1968 | Bartolomé Esteban Murillo | St Francis of Assisi at Prayer (identified) | unknown | public domain (artist d. 1682) | shard 33, row 456 |
| `p_murillo_ecce_homo.jpg` | 1382×1495 | Bartolomé Esteban Murillo | Ecce Homo (identified) | unknown | public domain (artist d. 1682) | shard 49, row 307 |
| `p_murillo_immaculate_conception.jpg` | 1382×1940 | Bartolomé Esteban Murillo | The Immaculate Conception (identified) | unknown | public domain (artist d. 1682) | shard 50, row 110 |
| `p_murillo_francis_embracing_christ.jpg` | 1374×2128 | Bartolomé Esteban Murillo | St Francis Embracing the Crucified Christ (identified) | c. 1668 | public domain (artist d. 1682) | shard 42, row 1047 |
| `p_elgreco_christ_cross_donors.jpg` | 1382×2129 | El Greco | Christ on the Cross Adored by Two Donors (identified) | c. 1590 | public domain (artist d. 1614) | shard 41, row 726 |
| `p_titian_ecce_homo.jpg` | 1382×1714 | Titian | Ecce Homo (Christ Crowned with Thorns) (identified) | unknown | public domain (artist d. 1576) | shard 36, row 998 |
| `p_vandyck_crucifixion.jpg` | 1382×1773 | Anthony van Dyck | Christ on the Cross (identified) | unknown | public domain (artist d. 1641) | shard 49, row 334 |
| `p_vandyck_st_peter.jpg` | 1382×1787 | Anthony van Dyck | The Apostle Peter (penitent, looking up) (identified) | unknown | public domain (artist d. 1641) | shard 50, row 100 |
| `p_rubens_risen_christ.jpg` | 1382×1676 | Peter Paul Rubens | The Risen Christ Triumphant (identified) | c. 1616 | public domain (artist d. 1640) | shard 24, row 379 |
| `p_raphael_transfiguration.jpg` | 1382×2082 | Raphael | The Transfiguration (identified) | 1516–20 | public domain (artist d. 1520) | shard 28, row 87 |
| `p_fraangelico_musician_angels.jpg` | 1381×1657 | Fra Angelico | Musician Angels (detail of the Linaiuoli Tabernacle) (identified) | 1433 | public domain (artist d. 1455) | shard 49, row 759 |
