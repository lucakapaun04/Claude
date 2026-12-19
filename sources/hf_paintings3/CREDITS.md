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
