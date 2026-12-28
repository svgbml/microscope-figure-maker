# Microscoopfiguur

Zet een schaalbalk op microscoopfoto's en maakt er één figuur van voor een verslag of artikel, met een letter per paneel.

*English: adds a scale bar to microscope photos and combines them into one lettered figure. Use the English button at the top right.*

<!-- screenshots:start -->
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/overview-dark.png"><img src="docs/screenshots/overview.png" alt="Het voorbeeld in Microscoopfiguur" width="1200"></picture>
<!-- screenshots:end -->

## Gebruiken

1. Download `Microscope-Figure-Maker.html` bij [Releases](../../releases/latest).
2. Dubbelklik op het bestand. Het opent in je browser.
3. Sleep je foto's in het venster, of open eerst het verzonnen voorbeeld.
4. Geef per beeld de schaal op en sla de figuur op als PNG of TIFF.

Installeren is niet nodig.

## De schaal

Het programma heeft per beeld de grootte van een pixel in µm nodig. Die komt uit:

- **het bestand**: TIFF uit ImageJ of met OME-gegevens. Zegt alleen de gewone resolutie iets over de schaal, dan vraagt het programma je om die te controleren. Een printresolutie zoals 300 dpi wordt niet als schaal gebruikt;
- **een meting**: zet twee punten op een afstand die je kent, bijvoorbeeld op een foto van een objectmicrometer;
- **jezelf**: vul µm per pixel of pixels per µm in.

Een schaal kun je onder een naam bewaren, zoals *40x*, en later opnieuw gebruiken. Hij geldt alleen voor hetzelfde objectief, dezelfde camera-instelling en beelden die niet zijn verkleind of vergroot. Het programma waarschuwt als de breedte van het beeld anders is.

## Wat het kan

- PNG, JPEG en TIFF openen: 8, 16 en 32 bit, grijs, RGB en palet, ook bestanden met meer lagen
- Uitsnede kiezen, en alle panelen in één keer dezelfde vergroting geven
- Zwart- en witpunt lineair aanpassen, en een kleur geven aan grijze fluorescentiebeelden
- Pijlen met tekst zetten
- Lengtes en oppervlakken meten op de foto, met de waarde in de figuur en alle metingen in een CSV-bestand
- Een deel uitvergroot in een hoek van het paneel tonen, met een eigen schaalbalk
- De figuur indelen in millimeters en opslaan met 150, 300 of 600 dpi
- Waarschuwen bij een ontbrekende schaal, te weinig pixels of een balk die niet past
- Een tekst voor het bijschrift maken, met schaalbalken, pixelgrootte en zwart- en witpunt per paneel

## Internet en updates

Je beelden blijven op je eigen computer. Zodra je een bestand opent, blokkeert de browser elke verbinding. Het programma kijkt hoogstens één keer per dag bij GitHub of er een nieuwe versie is; uitzetten kan bij *Uitleg*. Met *Bijwerken* vervangt het zichzelf in Chrome en Edge. In andere browsers download je zo het nieuwe bestand.

## Waar je op moet letten

- De schaalbalk is zo goed als de schaal die je invoert. Het programma kan niet zien of die klopt.
- Een meting is zo nauwkeurig als de schaal en als de plek waar je de punten zet. Zoom eerst in, of verplaats een punt met de pijltjestoetsen: één druk is één pixel.
- Een oppervlak klopt alleen als de omtrek zichzelf niet kruist.
- Een uitvergroting voegt geen detail toe. Het programma waarschuwt als er minder dan 300 dpi overblijft.
- Merkbestanden zoals .czi, .lif en .nd2, BigTIFF en TIFF met JPEG-compressie worden niet gelezen. Exporteer ze als gewone TIFF.
- De indeling wordt niet bewaard als je het programma sluit.
- Voor studie en verslagen; niet gevalideerd voor zaakonderzoek.

Getest in Chromium:

- In de opgeslagen figuur is de schaalbalk vergeleken met de strepen van een getekende objectmicrometer. Het verschil was kleiner dan een tiende pixel, bij 300 en 600 dpi.
- Met de muis gemeten op dezelfde objectmicrometer: 400 µm gaf 400 µm, een rechthoek van 26.000 µm² gaf 26.000 µm². In een uitvergroting van 2,5× stonden de strepen 2,5 keer zo ver uit elkaar.
- De TIFF-lezer is vergeleken met bestanden uit tifffile en Pillow, en geprobeerd met een echte ImageJ-stapel van [scikit-image](https://gitlab.com/scikit-image/data).

Niet getest: Firefox, Safari en bestanden rechtstreeks uit microscoopsoftware.

## Bronnen

- [TIFF 6.0](https://www.itu.int/itudoc/itu-t/com16/tiff-fx/docs/tiff6.pdf), en de manier waarop [ImageJ](https://bioimagebook.github.io/chapters/1-concepts/5-pixel_size/imagej.html) de pixelgrootte toont
- [JCB, richtlijnen voor figuren](https://rupress.org/jcb/pages/fig-vid-guidelines): een schaalbalk in plaats van een vergrotingsfactor, en minstens 300 dpi op printformaat
- [Neuropsychopharmacology, richtlijnen voor figuren](https://www.nature.com/npp/authors-and-referees/artwork-figures-tables): helderheid en contrast alleen gelijkmatig over het hele beeld aanpassen

Ben je al thuis in ImageJ, dan is de plugin [QuickFigures](https://pmc.ncbi.nlm.nih.gov/articles/PMC8577749/) een uitgebreider alternatief.

## Voor ontwikkelaars

Het is een browserprogramma in JavaScript, omdat het zo zonder installatie werkt en de browser al beelden kan openen en tekenen. Er zijn geen dependencies. `tiff.js` leest en schrijft TIFF, `calc.js` bevat het rekenwerk, `app.js` de interface, `text.js` de teksten en `example.js` tekent het voorbeeld. De bestanden die met `kit` beginnen zijn hetzelfde als in [tool-starter](https://github.com/svgbml/tool-starter).

```
node --test            # tests
node build.js          # maakt dist/Microscope-Figure-Maker.html
node look.js           # maakt schermafbeeldingen (heeft Playwright nodig)
node look-measure.js   # bedient het programma en meet de figuur na (heeft Playwright nodig)
```

`test-data/make.py` maakt de TIFF-bestanden voor de tests.

Nieuwe versie uitbrengen: verhoog `version` in `tool.js` en start bij *Actions* de workflow *Release*. Die maakt de release en zet het programma op de branch `program`, waar de updater kijkt. De updater werkt alleen als de repository openbaar is.
