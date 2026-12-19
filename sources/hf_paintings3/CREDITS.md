# Hugging Face WikiArt paintings, batch 3: credits

Source dataset: [`huggan/wikiart`](https://huggingface.co/datasets/huggan/wikiart) on Hugging Face (images from WikiArt.org). Rows were located by scanning the label columns (artist, genre, style) of all 72 parquet shards. Then only the parquet data pages holding the chosen rows were fetched, using HTTP range requests. Nothing here repeats a row, or another version of a composition, already used in `sources/hf_paintings/` or `sources/hf_paintings2/`.

**Titles:** the dataset has no title or date labels, only artist, genre and style class labels. Every title below was identified by eye and is marked "(identified)". Years are given only where the identification is fairly confident. The artist comes from the dataset's artist label.

**Rights:** every artist died before 1900, except Viktor Vasnetsov (d. 1926), whom the brief explicitly allowed. All of these works are public domain. Faithful 2D reproductions of PD paintings are generally treated as PD too (e.g. in the US). Note that the dataset card itself says "license: unknown" and "non-commercial research purpose" for the collection as a whole.

**Format:** JPEG quality 93, at the dataset's native resolution (short side up to 1382 px, and at least 1300 px for every file). Scan margins, paper edges, frames and caption banners were cropped off. The caption banners include the creationism.org title and verse bands on the Doré Bible plates and the printed captions under the Doré Dante plates. Arched (round-topped) panels have their two top corners, which lay outside the painting, filled with a blurred continuation of the painting's own edge colours, so no white or frame shows. These files are marked "arch corners filled" below.

**Orientation:** every file is portrait.

| Theme | File | Artist | Title | Year | Status | Dataset row |
|---|---|---|---|---|---|---|
| passion | `passion/p_durer_man_of_sorrows.jpg` | Albrecht Dürer | Christ as the Man of Sorrows (half-length, crown of thorns, arms crossed) (identified) | unknown | public domain (artist d. 1528) | shard 9, row 1130 |
| passion | `passion/p_durer_man_of_sorrows_seated.jpg` | Albrecht Dürer | Man of Sorrows (Christ seated, head on hand, crown of thorns; Karlsruhe) (identified) | c. 1493–94 | public domain (artist d. 1528) | shard 16, row 37 |
| passion | `passion/p_durer_head_dead_christ.jpg` | Albrecht Dürer | Head of the Dead Christ (charcoal drawing) (identified) | 1503 | public domain (artist d. 1528) | shard 3, row 499 |
| passion | `passion/p_durer_man_of_sorrows_column.jpg` | Albrecht Dürer | Man of Sorrows by the Column (Engraved Passion title) (identified) | 1509 | public domain (artist d. 1528) | shard 10, row 706 |
| passion | `passion/p_durer_flagellation.jpg` | Albrecht Dürer | The Flagellation (Engraved Passion) (identified) | 1512 | public domain (artist d. 1528) | shard 1, row 708 |
| passion | `passion/p_dore_crown_of_thorns.jpg` | Gustave Doré | The Crown of Thorns (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 13, row 454 |
| passion | `passion/p_dore_christ_presented_people.jpg` | Gustave Doré | Christ Presented to the People (Ecce Homo; Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 3, row 99 |
| passion | `passion/p_dore_christ_leaving_praetorium.jpg` | Gustave Doré | Christ Leaving the Praetorium (painting) (identified); top 20% cropped, remaining arch corners filled | 1867–72 | public domain (artist d. 1883) | shard 4, row 25 |
| passion | `passion/p_dore_erection_of_cross.jpg` | Gustave Doré | The Erection of the Cross (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 13, row 479 |
| passion | `passion/p_dore_descent_from_cross.jpg` | Gustave Doré | The Descent from the Cross (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 9, row 803 |
| passion | `passion/p_dore_resurrection.jpg` | Gustave Doré | The Resurrection (angel at the empty tomb; Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 7, row 945 |
| passion | `passion/p_rembrandt_christ_on_cross.jpg` | Rembrandt van Rijn | Christ on the Cross (Le Mas-d'Agenais) (identified); arch corners filled | 1631 | public domain (artist d. 1669) | shard 2, row 115 |
| passion | `passion/p_rembrandt_raising_of_cross.jpg` | Rembrandt van Rijn | The Raising of the Cross (Munich Passion series) (identified); arch corners filled | c. 1633 | public domain (artist d. 1669) | shard 9, row 149 |
| passion | `passion/p_rembrandt_descent_from_cross.jpg` | Rembrandt van Rijn | The Descent from the Cross (Munich Passion series) (identified); arch corners filled | c. 1633 | public domain (artist d. 1669) | shard 1, row 556 |
| passion | `passion/p_rembrandt_entombment.jpg` | Rembrandt van Rijn | The Entombment (Munich Passion series) (identified); arch corners filled | c. 1635–39 | public domain (artist d. 1669) | shard 6, row 722 |
| passion | `passion/p_rembrandt_resurrection.jpg` | Rembrandt van Rijn | The Resurrection (Munich Passion series) (identified); arch corners filled | c. 1635–39 | public domain (artist d. 1669) | shard 9, row 570 |
| passion | `passion/p_goya_christ_mount_of_olives.jpg` | Francisco Goya | Christ on the Mount of Olives (identified) | 1819 | public domain (artist d. 1828) | shard 23, row 622 |
| passion | `passion/p_goya_taking_of_christ.jpg` | Francisco Goya | The Taking of Christ (Toledo Cathedral) (identified); arch corners filled | 1798 | public domain (artist d. 1828) | shard 25, row 496 |
| passion | `passion/p_manet_christ_crowned_thorns.jpg` | Édouard Manet | Christ crowned with thorns (head study; exact title uncertain) (identified) | unknown | public domain (artist d. 1883) | shard 26, row 1051 |
| passion | `passion/p_memling_christ_crowned_thorns.jpg` | Hans Memling | Christ Crowned with Thorns, Blessing (Genoa) (identified) | unknown | public domain (artist d. 1494) | shard 40, row 792 |
| passion | `passion/p_memling_mourning_women.jpg` | Hans Memling | Mourning Virgin and holy women (detail from a Lamentation/Crucifixion panel) (identified) | unknown | public domain (artist d. 1494) | shard 20, row 272 |
| passion | `passion/p_bosch_christ_carrying_cross.jpg` | Hieronymus Bosch | Christ Carrying the Cross (El Escorial) (identified) | c. 1498–1505 | public domain (artist d. 1516) | shard 35, row 238 |
| passion | `passion/p_rubens_christ_on_straw.jpg` | Peter Paul Rubens | The Lamentation (Christ on the Straw, Antwerp triptych centre) (identified) | 1617–18 | public domain (artist d. 1640) | shard 18, row 590 |
| passion | `passion/p_veronese_dead_christ_angels.jpg` | Paolo Veronese | The Dead Christ Supported by Angels (identified) | c. 1580s | public domain (artist d. 1588) | shard 32, row 438 |
| passion | `passion/p_veronese_crucifixion.jpg` | Paolo Veronese | The Crucifixion (dark sky, Mary and John) (identified) | unknown | public domain (artist d. 1588) | shard 43, row 503 |
| passion | `passion/p_titian_crucifixion.jpg` | Titian | The Crucifixion (El Escorial) (identified) | c. 1555 | public domain (artist d. 1576) | shard 34, row 250 |
| passion | `passion/p_titian_crowning_thorns.jpg` | Titian | The Crowning with Thorns (Munich) (identified) | c. 1570 | public domain (artist d. 1576) | shard 20, row 311 |
| passion | `passion/p_titian_resurrection.jpg` | Titian | The Resurrection (Averoldi Polyptych centre panel) (identified) | 1520–22 | public domain (artist d. 1576) | shard 43, row 926 |
| passion | `passion/p_michelangelo_pieta_colonna.jpg` | Michelangelo | Pietà for Vittoria Colonna (drawing) (identified) | c. 1540 | public domain (artist d. 1564) | shard 37, row 731 |
| passion | `passion/p_murillo_christ_gethsemane.jpg` | Bartolomé Esteban Murillo | Christ in the Garden of Gethsemane (angel with chalice) (identified) | c. 1665–80 | public domain (artist d. 1682) | shard 19, row 171 |
| passion | `passion/p_tintoretto_christ_before_pilate.jpg` | Tintoretto | Christ before Pilate (Scuola Grande di San Rocco) (identified) | 1566–67 | public domain (artist d. 1594) | shard 26, row 1027 |
| passion | `passion/p_raphael_risen_christ_blessing.jpg` | Raphael | The Resurrected Christ Blessing (Brescia) (identified) | c. 1502–05 | public domain (artist d. 1520) | shard 34, row 176 |
| mary | `mary/p_durer_virgin_praying.jpg` | Albrecht Dürer | The Virgin Mary in Prayer (Berlin) (identified) | 1518 | public domain (artist d. 1528) | shard 4, row 156 |
| mary | `mary/p_durer_mater_dolorosa.jpg` | Albrecht Dürer | Mater Dolorosa (Seven Sorrows altarpiece centre panel, Munich) (identified) | c. 1495–98 | public domain (artist d. 1528) | shard 15, row 1069 |
| mary | `mary/p_durer_haller_madonna.jpg` | Albrecht Dürer | Virgin and Child (Haller Madonna) (identified) | c. 1496–99 | public domain (artist d. 1528) | shard 0, row 691 |
| mary | `mary/p_dore_annunciation.jpg` | Gustave Doré | The Annunciation (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 0, row 574 |
| mary | `mary/p_dore_woman_clothed_sun.jpg` | Gustave Doré | The Crowned Virgin: A Vision of John (Woman Clothed with the Sun; Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 13, row 508 |
| mary | `mary/p_rembrandt_holy_family_angels.jpg` | Rembrandt van Rijn | The Holy Family with Angels (Hermitage) (identified) | 1645 | public domain (artist d. 1669) | shard 15, row 663 |
| mary | `mary/p_vandyck_virgin_st_anthony.jpg` | Anthony van Dyck | The Virgin and Child with St Anthony of Padua (identified) | c. 1630s | public domain (artist d. 1641) | shard 29, row 1111 |
| mary | `mary/p_murillo_mater_dolorosa.jpg` | Bartolomé Esteban Murillo | Mater Dolorosa (Virgin of Sorrows, looking up) (identified) | c. 1660s | public domain (artist d. 1682) | shard 20, row 577 |
| mary | `mary/p_murillo_immaculate_escorial.jpg` | Bartolomé Esteban Murillo | The Immaculate Conception (Immaculate of El Escorial) (identified) | c. 1660–65 | public domain (artist d. 1682) | shard 29, row 120 |
| mary | `mary/p_murillo_virgin_child_closeup.jpg` | Bartolomé Esteban Murillo | Virgin and Child (close half-length; detail) (identified) | unknown | public domain (artist d. 1682) | shard 42, row 915 |
| mary | `mary/p_fraangelico_virgin_annunciate.jpg` | Fra Angelico | The Virgin Annunciate (detail of an Annunciation, gold ground) (identified) | c. 1430s | public domain (artist d. 1455) | shard 23, row 728 |
| mary | `mary/p_fraangelico_madonna_child.jpg` | Fra Angelico | Madonna and Child (blue mantle, gold ground) (identified); arch corners filled | c. 1430s | public domain (artist d. 1455) | shard 50, row 371 |
| mary | `mary/p_goya_annunciation.jpg` | Francisco Goya | The Annunciation (identified) | 1785 | public domain (artist d. 1828) | shard 20, row 608 |
| mary | `mary/p_memling_madonna_apple.jpg` | Hans Memling | Virgin and Child with an Apple (Diptych of Maarten van Nieuwenhove) (identified) | 1487 | public domain (artist d. 1494) | shard 20, row 762 |
| mary | `mary/p_memling_annunciation.jpg` | Hans Memling | The Annunciation (Lehman Collection) (identified) | c. 1480–89 | public domain (artist d. 1494) | shard 21, row 324 |
| mary | `mary/p_leonardo_litta_madonna.jpg` | Leonardo da Vinci | Madonna Litta (attributed) (identified) | c. 1490 | public domain (artist d. 1519) | shard 20, row 980 |
| mary | `mary/p_leonardo_virgin_of_rocks.jpg` | Leonardo da Vinci | The Virgin of the Rocks (Louvre) (identified); arch corners filled | 1483–86 | public domain (artist d. 1519) | shard 19, row 72 |
| mary | `mary/p_cranach_madonna_grapes.jpg` | Lucas Cranach the Elder | Madonna and Child with a Bunch of Grapes (identified) | c. 1509–10 | public domain (artist d. 1553) | shard 21, row 605 |
| mary | `mary/p_veronese_coronation_virgin.jpg` | Paolo Veronese | The Coronation of the Virgin (identified) | c. 1586 | public domain (artist d. 1588) | shard 17, row 376 |
| mary | `mary/p_rubens_madonna_vallicella.jpg` | Peter Paul Rubens | Madonna della Vallicella adored by angels (Chiesa Nuova, Rome) (identified) | 1608 | public domain (artist d. 1640) | shard 22, row 520 |
| mary | `mary/p_rubens_immaculate_conception.jpg` | Peter Paul Rubens | The Immaculate Conception (Prado) (identified) | 1628–29 | public domain (artist d. 1640) | shard 49, row 293 |
| mary | `mary/p_perugino_virgin_head.jpg` | Pietro Perugino | Head of the mourning Virgin (detail of a Lamentation/Crucifixion) (identified) | unknown | public domain (artist d. 1523) | shard 29, row 808 |
| mary | `mary/p_perugino_assumption.jpg` | Pietro Perugino | The Assumption of the Virgin (Vallombrosa altarpiece) (identified) | 1500 | public domain (artist d. 1523) | shard 22, row 588 |
| mary | `mary/p_raphael_sistine_madonna.jpg` | Raphael | The Sistine Madonna (identified) | 1512–13 | public domain (artist d. 1520) | shard 36, row 524 |
| mary | `mary/p_raphael_madonna_granduca.jpg` | Raphael | Madonna del Granduca (identified) | c. 1505 | public domain (artist d. 1520) | shard 19, row 402 |
| mary | `mary/p_raphael_tempi_madonna.jpg` | Raphael | The Tempi Madonna (identified) | 1508 | public domain (artist d. 1520) | shard 32, row 221 |
| mary | `mary/p_titian_assunta.jpg` | Titian | Assumption of the Virgin (Assunta, Frari, Venice) (identified); arch corners filled | 1516–18 | public domain (artist d. 1576) | shard 18, row 863 |
| mary | `mary/p_titian_mater_dolorosa.jpg` | Titian | Mater Dolorosa with Raised Hands (Prado) (identified) | 1554 | public domain (artist d. 1576) | shard 45, row 636 |
| mary | `mary/p_titian_annunciation.jpg` | Titian | The Annunciation (San Salvador, Venice) (identified) | c. 1563–65 | public domain (artist d. 1576) | shard 37, row 638 |
| mary | `mary/p_rossetti_ecce_ancilla.jpg` | Dante Gabriel Rossetti | Ecce Ancilla Domini! (The Annunciation) (identified) | 1849–50 | public domain (artist d. 1882) | shard 50, row 468 |
| mary | `mary/p_jordaens_holy_family_candlelight.jpg` | Jacob Jordaens | The Holy Family by Candlelight (Virgin with sleeping Child) (identified) | unknown | public domain (artist d. 1678) | shard 33, row 1078 |
| saints | `saints/p_rubens_st_francis_stigmata.jpg` | Peter Paul Rubens | St Francis of Assisi Receiving the Stigmata (identified) | c. 1630s | public domain (artist d. 1640) | shard 46, row 522 |
| saints | `saints/p_manet_monk_at_prayer.jpg` | Édouard Manet | Monk at Prayer (Franciscan kneeling, skull) (identified) | c. 1865 | public domain (artist d. 1883) | shard 29, row 905 |
| saints | `saints/p_durer_st_jerome.jpg` | Albrecht Dürer | St Jerome (Lisbon; finger on skull) (identified) | 1521 | public domain (artist d. 1528) | shard 15, row 1036 |
| saints | `saints/p_titian_st_jerome.jpg` | Titian | St Jerome in Penitence (in the wilderness) (identified) | c. 1550s | public domain (artist d. 1576) | shard 34, row 241 |
| saints | `saints/p_rubens_st_jerome.jpg` | Peter Paul Rubens | St Jerome in his Hermitage (with putti and lion) (identified) | c. 1608–09 | public domain (artist d. 1640) | shard 49, row 216 |
| saints | `saints/p_rubens_st_peter.jpg` | Peter Paul Rubens | St Peter (Apostle series, with keys) (identified) | c. 1610–12 | public domain (artist d. 1640) | shard 42, row 859 |
| saints | `saints/p_goya_st_peter_repentant.jpg` | Francisco Goya | St Peter Repentant (identified) | c. 1820–24 | public domain (artist d. 1828) | shard 38, row 979 |
| saints | `saints/p_rembrandt_st_paul_prison.jpg` | Rembrandt van Rijn | St Paul in Prison (identified) | 1627 | public domain (artist d. 1669) | shard 5, row 1038 |
| saints | `saints/p_murillo_st_augustine.jpg` | Bartolomé Esteban Murillo | St Augustine (bishop with book) (identified) | unknown | public domain (artist d. 1682) | shard 50, row 270 |
| saints | `saints/p_titian_penitent_magdalene.jpg` | Titian | The Penitent Magdalene (identified) | c. 1555–65 | public domain (artist d. 1576) | shard 32, row 968 |
| saints | `saints/p_murillo_penitent_magdalene.jpg` | Bartolomé Esteban Murillo | The Penitent Magdalene (identified) | c. 1650–55 | public domain (artist d. 1682) | shard 49, row 355 |
| saints | `saints/p_leonardo_st_john_baptist.jpg` | Leonardo da Vinci | St John the Baptist (Louvre) (identified) | c. 1513–16 | public domain (artist d. 1519) | shard 25, row 736 |
| saints | `saints/p_titian_st_john_baptist.jpg` | Titian | St John the Baptist in the Wilderness (identified) | c. 1540 | public domain (artist d. 1576) | shard 33, row 861 |
| saints | `saints/p_raphael_st_michael_satan.jpg` | Raphael | St Michael Vanquishing Satan (Louvre) (identified) | 1518 | public domain (artist d. 1520) | shard 28, row 1025 |
| saints | `saints/p_moreau_st_michael.jpg` | Gustave Moreau | The Archangel Michael Vanquishing Satan (identified) | 1876–78 | public domain (artist d. 1898) | shard 33, row 672 |
| saints | `saints/p_perugino_archangel_michael.jpg` | Pietro Perugino | The Archangel Michael (Certosa di Pavia altarpiece panel) (identified) | c. 1496–1500 | public domain (artist d. 1523) | shard 50, row 244 |
| saints | `saints/p_raphael_st_sebastian.jpg` | Raphael | St Sebastian (Bergamo) (identified) | c. 1501–02 | public domain (artist d. 1520) | shard 22, row 181 |
| saints | `saints/p_perugino_st_sebastian.jpg` | Pietro Perugino | St Sebastian (half-length, looking up) (identified) | c. 1493–94 | public domain (artist d. 1523) | shard 31, row 468 |
| saints | `saints/p_moreau_st_george.jpg` | Gustave Moreau | St George and the Dragon (identified) | c. 1889–90 | public domain (artist d. 1898) | shard 49, row 676 |
| saints | `saints/p_burnejones_st_george.jpg` | Edward Burne-Jones | St George (standing in armour) (identified) | 1873–77 | public domain (artist d. 1898) | shard 30, row 260 |
| saints | `saints/p_raphael_st_catherine.jpg` | Raphael | St Catherine of Alexandria (National Gallery, London) (identified) | c. 1507 | public domain (artist d. 1520) | shard 25, row 278 |
| saints | `saints/p_vandyck_st_rosalia.jpg` | Anthony van Dyck | St Rosalia Crowned by Angels (identified) | 1624 | public domain (artist d. 1641) | shard 24, row 653 |
| saints | `saints/p_raphael_st_margaret.jpg` | Raphael | St Margaret (Vienna; with the dragon) (identified) | c. 1518 | public domain (artist d. 1520) | shard 49, row 665 |
| saints | `saints/p_vasnetsov_nestor_chronicler.jpg` | Viktor Vasnetsov | St Nestor the Chronicler (monk at his lectern) (identified) | 1919 | public domain (artist d. 1926) | shard 30, row 913 |
| saints | `saints/p_perugino_old_saint.jpg` | Pietro Perugino | An old saint in a blue habit (fragment; probably a hermit saint) (identified) | unknown | public domain (artist d. 1523) | shard 49, row 941 |
| saints | `saints/p_perugino_young_monk.jpg` | Pietro Perugino | A young Benedictine saint praying (from the San Pietro polyptych, Perugia) (identified) | c. 1496–1500 | public domain (artist d. 1523) | shard 50, row 362 |
| saints | `saints/p_vandyck_apostle_head.jpg` | Anthony van Dyck | Head of an Apostle (study) (identified) | c. 1618–20 | public domain (artist d. 1641) | shard 41, row 1063 |
| saints | `saints/p_jordaens_apostle_praying.jpg` | Jacob Jordaens | Old man praying, looking up (head of an apostle) (identified) | unknown | public domain (artist d. 1678) | shard 49, row 209 |
| saints | `saints/p_vandyck_st_john_evangelist.jpg` | Anthony van Dyck | St John the Evangelist (with chalice; Apostle series) (identified) | c. 1618–20 | public domain (artist d. 1641) | shard 40, row 50 |
| saints | `saints/p_rembrandt_apostle_simon.jpg` | Rembrandt van Rijn | The Apostle Simon (identified) | 1661 | public domain (artist d. 1669) | shard 3, row 101 |
| saints | `saints/p_raphael_liberation_st_peter.jpg` | Raphael | The Liberation of St Peter (detail, Stanza di Eliodoro) (identified) | 1514 | public domain (artist d. 1520) | shard 35, row 716 |
| heaven | `heaven/p_dore_paradiso_jacobs_ladder.jpg` | Gustave Doré | The Golden Ladder of the Contemplatives, Heaven of Saturn (Paradiso XXI, Divine Comedy engraving) (identified) | 1868 | public domain (artist d. 1883) | shard 13, row 379 |
| heaven | `heaven/p_dore_paradiso_empyrean.jpg` | Gustave Doré | The Empyrean, the Celestial Rose (Paradiso XXXI, Divine Comedy engraving) (identified) | 1868 | public domain (artist d. 1883) | shard 13, row 551 |
| heaven | `heaven/p_dore_paradiso_cross_of_mars.jpg` | Gustave Doré | The Cross of Christ in the Heaven of Mars (Paradiso XIV, Divine Comedy engraving) (identified) | 1868 | public domain (artist d. 1883) | shard 5, row 521 |
| heaven | `heaven/p_dore_paradiso_angels.jpg` | Gustave Doré | Angels in flight bearing souls (Divine Comedy engraving; probably Paradiso) (identified) | 1868 | public domain (artist d. 1883) | shard 7, row 607 |
| heaven | `heaven/p_dore_paradise_lost_angelic_host.jpg` | Gustave Doré | The angelic host on clouds (Paradise Lost engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 2, row 710 |
| heaven | `heaven/p_dore_paradise_lost_war_in_heaven.jpg` | Gustave Doré | The War in Heaven, fall of the rebel angels (Paradise Lost engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 2, row 700 |
| heaven | `heaven/p_dore_transfiguration.jpg` | Gustave Doré | The Transfiguration (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 13, row 463 |
| heaven | `heaven/p_dore_new_jerusalem.jpg` | Gustave Doré | The New Jerusalem (Doré Bible engraving) (identified) | 1866 | public domain (artist d. 1883) | shard 4, row 572 |
| heaven | `heaven/p_rembrandt_ascension.jpg` | Rembrandt van Rijn | The Ascension of Christ (Munich Passion series) (identified); arch corners filled | 1636 | public domain (artist d. 1669) | shard 3, row 986 |
| heaven | `heaven/p_rembrandt_archangel_leaving_tobit.jpg` | Rembrandt van Rijn | The Archangel Raphael Leaving Tobit's Family (Louvre) (identified) | 1637 | public domain (artist d. 1669) | shard 15, row 625 |
| heaven | `heaven/p_titian_pentecost.jpg` | Titian | Pentecost (Santa Maria della Salute, Venice) (identified) | c. 1545 | public domain (artist d. 1576) | shard 24, row 461 |
| heaven | `heaven/p_titian_archangel_gabriel.jpg` | Titian | The Archangel Gabriel (detail of an Annunciation, "Ave Gratia Plena") (identified) | c. 1535 | public domain (artist d. 1576) | shard 43, row 316 |
| heaven | `heaven/p_titian_la_gloria.jpg` | Titian | La Gloria (The Trinity in Glory; El Escorial / Prado) (identified) | 1551–54 | public domain (artist d. 1576) | shard 50, row 140 |
| heaven | `heaven/p_raphael_vision_of_ezekiel.jpg` | Raphael | The Vision of Ezekiel (Palazzo Pitti) (identified) | c. 1518 | public domain (artist d. 1520) | shard 33, row 537 |
| heaven | `heaven/p_raphael_disputa_glory.jpg` | Raphael | God the Father, Christ and the Virgin in glory (detail of the Disputation of the Holy Sacrament) (identified) | 1509–10 | public domain (artist d. 1520) | shard 50, row 147 |
| heaven | `heaven/p_raphael_angel.jpg` | Raphael | Angel (fragment of the Baronci altarpiece, Brescia) (identified) | 1500–01 | public domain (artist d. 1520) | shard 34, row 803 |
| heaven | `heaven/p_perugino_ascension.jpg` | Pietro Perugino | The Ascension of Christ (Sansepolcro / Lyon) (identified) | c. 1496–1500 | public domain (artist d. 1523) | shard 17, row 614 |
| heaven | `heaven/p_perugino_angel_violin.jpg` | Pietro Perugino | Musician angel playing the viol (altarpiece panel) (identified) | c. 1490s | public domain (artist d. 1523) | shard 25, row 597 |
| heaven | `heaven/p_perugino_archangel_raphael.jpg` | Pietro Perugino | The Archangel Raphael with Tobias (Certosa di Pavia altarpiece panel) (identified) | c. 1496–1500 | public domain (artist d. 1523) | shard 20, row 38 |
| heaven | `heaven/p_fraangelico_annunciation_angel.jpg` | Fra Angelico | The Angel of the Annunciation (detail, gold ground) (identified) | c. 1430s | public domain (artist d. 1455) | shard 19, row 1099 |
| heaven | `heaven/p_fraangelico_transfiguration.jpg` | Fra Angelico | The Transfiguration (fresco, San Marco, Florence) (identified); arch corners filled | c. 1440–42 | public domain (artist d. 1455) | shard 49, row 934 |
| heaven | `heaven/p_fraangelico_coronation_angels.jpg` | Fra Angelico | Angels playing music (detail of the Coronation of the Virgin, Uffizi) (identified); a different work from the Linaiuoli Tabernacle angels in hf_paintings2 | c. 1434–35 | public domain (artist d. 1455) | shard 50, row 76 |
| heaven | `heaven/p_memling_angel_palm.jpg` | Hans Memling | Angel holding an olive branch (gold ground) (identified) | c. 1480 | public domain (artist d. 1494) | shard 45, row 957 |
| heaven | `heaven/p_bosch_ascent_empyrean.jpg` | Hieronymus Bosch | Ascent of the Blessed (Visions of the Hereafter) (identified) | c. 1505–15 | public domain (artist d. 1516) | shard 49, row 456 |
| heaven | `heaven/p_michelangelo_persian_sibyl.jpg` | Michelangelo | The Persian Sibyl (Sistine Chapel ceiling) (identified) | 1508–12 | public domain (artist d. 1564) | shard 18, row 637 |
| heaven | `heaven/p_michelangelo_zechariah.jpg` | Michelangelo | The Prophet Zechariah (Sistine Chapel ceiling) (identified) | 1508–12 | public domain (artist d. 1564) | shard 32, row 957 |
| heaven | `heaven/p_michelangelo_jeremiah.jpg` | Michelangelo | The Prophet Jeremiah (Sistine Chapel ceiling) (identified) | 1508–12 | public domain (artist d. 1564) | shard 50, row 209 |
| heaven | `heaven/p_burnejones_angel_trumpet.jpg` | Edward Burne-Jones | Angel playing a trumpet (musician angel) (identified) | c. 1870s–80s | public domain (artist d. 1898) | shard 49, row 983 |
| heaven | `heaven/p_burnejones_three_angels.jpg` | Edward Burne-Jones | Three angels (design for stained glass) (identified) | unknown | public domain (artist d. 1898) | shard 24, row 907 |
| heaven | `heaven/p_vasnetsov_angel.jpg` | Viktor Vasnetsov | Angel (design for St Volodymyr's Cathedral, Kyiv) (identified) | 1885–96 | public domain (artist d. 1926) | shard 50, row 182 |
| heaven | `heaven/p_murillo_baptism_of_christ.jpg` | Bartolomé Esteban Murillo | The Baptism of Christ (Holy Spirit as dove; Seville Cathedral) (identified) | c. 1655 | public domain (artist d. 1682) | shard 35, row 538 |
