#!/usr/bin/env python3
"""Generates project.vforge.json for the lesson (narration lives here, one sentence per line)."""
import json, os

CH = {
 'intro': 'Introduzione', 'ana': 'Anatomia funzionale', 'fm': 'Fatica muscolare', 'ft': 'Fatica tendinea',
 'les': 'Le lesioni', 'val': 'Valutazione', 'tempi': 'Tempi di recupero', 'riab': 'Riabilitazione', 'rts': 'Ritorno allo sport'
}

# Voice: Gemini "Puck" by default (needs GEMINI_API_KEY, e.g. as a network secret
# for generativelanguage.googleapis.com). VFORGE_VOICE=kokoro selects the offline
# Kokoro voice, whose Italian needs the stress/respelling hints below.
GEMINI_TTS = {"provider": "gemini", "voice": "Puck", "language": "it-IT", "sentenceGapMs": 420}
KOKORO_TTS = {"provider": "kokoro", "voice": "if_sara", "language": "it-IT", "speed": 0.97, "sentenceGapMs": 420,
              "pronunciations": {
                "peroneo": "peronèo", "peronei": "peronèi", "sarcomero": "sarcòmero", "tenociti": "tenòciti",
                "tropocollagene": "tropocollàgene", "isteresi": "istèresi", "isotonia": "isotonìa",
                "Cook": "Cuk", "Silbernagel": "Sìlbernaghel", "Coleman": "Còlman", "Myerson": "Màierson",
                "skater": "skèiter", "side hop": "sàid hop", "Y balance": "uài bàlans", "os peroneum": "os peronèum",
                "crimp": "crìmp"
              }}
TTS = KOKORO_TTS if os.environ.get("VFORGE_VOICE") == "kokoro" else GEMINI_TTS

S = []
def scene(id, ch, lines, **kw):
    S.append(dict(id=id, chapter=CH[ch], html=f'./scenes/{id}.html', narration=' '.join(lines), duration='auto', **kw))

scene('01-intro', 'intro', [
 "Benvenuto in questa lezione dedicata ai muscoli peronei e ai loro tendini.",
 "L'obiettivo è ragionare come un fisioterapista: capire come si affaticano un muscolo e un tendine, perché i tendini che scorrono dietro e sotto il malleolo laterale si lesionano, quanto tempo serve davvero per guarire e quali esercizi scegliere, fase dopo fase.",
 "Partiamo dall'anatomia, perché ogni decisione riabilitativa nasce da lì.",
])
scene('02-percorso', 'intro', [
 "Ecco il percorso.",
 "Primo, l'anatomia funzionale dei peronei.",
 "Secondo, la fatica muscolare: dove si rompe la catena che produce forza.",
 "Terzo, la fatica del tendine, che segue regole completamente diverse.",
 "Quarto, le lesioni tipiche e come si valutano.",
 "Quinto, i tempi biologici di guarigione.",
 "E infine il programma di esercizi, dalla protezione iniziale fino al ritorno allo sport.",
])
scene('03-loggia', 'ana', [
 "I peronei occupano la loggia laterale della gamba.",
 "Il peroneo lungo nasce dalla testa e dai due terzi superiori della faccia laterale del perone.",
 "Il peroneo breve, più profondo, nasce dai due terzi inferiori.",
 "Entrambi sono innervati dal nervo peroneo superficiale, con fibre che provengono soprattutto dalle radici quinta lombare e prima sacrale.",
 "Il terzo peroneo, invece, appartiene alla loggia anteriore ed è innervato dal peroneo profondo: lo citiamo solo per non confonderlo.",
 "Già a metà gamba i ventri muscolari lasciano spazio ai tendini, che scendono verso la caviglia.",
])
scene('04-retromalleolare', 'ana', [
 "Ora la zona chiave: il tratto retromalleolare.",
 "Dietro al malleolo laterale c'è un solco osseo, il solco retromalleolare del perone.",
 "Qui i due tendini corrono insieme, avvolti in una guaina sinoviale comune: il breve sta davanti, a diretto contatto con l'osso, il lungo sta dietro e lo spinge contro il perone.",
 "A tenerli in sede c'è il retinacolo superiore dei peronei, una banda fibrosa che va dal perone al calcagno.",
 "Il malleolo funziona come una puleggia: il tendine cambia direzione di quasi novanta gradi, e in questo punto subisce non solo trazione, ma anche compressione e attrito.",
 "Ricordalo, perché è proprio qui che nascono quasi tutte le lesioni.",
])
scene('05-inserzioni', 'ana', [
 "Sotto la punta del malleolo i tendini si separano.",
 "Sulla faccia laterale del calcagno c'è il tubercolo peroneale: il breve passa sopra, il lungo passa sotto, ciascuno nella propria guaina, trattenuti dal retinacolo inferiore.",
 "Il peroneo breve si inserisce sulla tuberosità alla base del quinto metatarso.",
 "Il peroneo lungo invece gira attorno al cuboide, entra nella pianta del piede e la attraversa in diagonale, fino alla base del primo metatarso e al cuneiforme mediale.",
 "Vicino al cuboide, nello spessore del tendine, una parte delle persone ha un piccolo osso sesamoide, l'os peroneum.",
 "Ci sono anche zone a scarsa vascolarizzazione: per il breve dietro al malleolo, per il lungo attorno al malleolo e al cuboide.",
 "Sono i punti più fragili.",
])
scene('06-funzione', 'ana', [
 "Passiamo alla funzione.",
 "Entrambi sono i principali evertori del piede e contribuiscono alla flessione plantare.",
 "Il peroneo lungo, in più, abbassa il primo raggio: stabilizza la colonna mediale nella spinta e, insieme al tibiale anteriore, forma una sorta di staffa sotto l'arco del piede.",
 "Ma il ruolo più importante, per noi, è un altro: sono gli stabilizzatori dinamici contro la distorsione in inversione.",
 "Quando il piede ruota bruscamente verso l'interno, il riflesso dei peronei parte dopo circa cinquanta, sessanta millisecondi, ma la forza utile arriva solo oltre i cento.",
 "Spesso, cioè, arriva tardi.",
 "Per questo contano la pre attivazione e la rigidità del muscolo prima dell'appoggio, e per questo la fatica, come vedremo, è così pericolosa.",
])
scene('07-catena', 'fm', [
 "Che cos'è la fatica muscolare?",
 "È una riduzione, indotta dall'esercizio, della capacità di produrre forza o potenza, reversibile con il riposo.",
 "Attenzione: compare molto prima del momento in cui sei costretto a fermarti.",
 "Per capirla, segui la catena del comando motorio: corteccia, midollo spinale, motoneurone, giunzione neuromuscolare, membrana della fibra, rilascio del calcio e, infine, i ponti trasversali tra actina e miosina.",
 "Ogni anello può cedere.",
 "Se cedono gli anelli a monte parliamo di fatica centrale; se cede il muscolo stesso, di fatica periferica.",
])
scene('08-sarcomero', 'fm', [
 "Entriamo nel sarcomero, l'unità contrattile.",
 "La contrazione avviene quando il calcio, liberato dal reticolo sarcoplasmatico, scopre i siti di legame sull'actina: le teste di miosina si agganciano e tirano.",
 "Durante uno sforzo intenso la fosfocreatina si consuma e si accumula fosfato inorganico.",
 "Il fosfato riduce la forza di ogni singolo ponte e, entrando nel reticolo, precipita con il calcio, così ne viene rilasciato meno.",
 "Si aggiungono il potassio che si accumula fuori dalla fibra, rendendo la membrana meno eccitabile, e i radicali liberi, che riducono la sensibilità al calcio.",
 "E l'acido lattico?",
 "Non è il grande colpevole che si pensava: l'acidosi ha un ruolo minore, e il lattato è perfino un combustibile.",
])
scene('09-centrale', 'fm', [
 "La fatica centrale è una riduzione della spinta nervosa verso il muscolo.",
 "Le terminazioni sensitive dei gruppi tre e quattro, stimolate dai metaboliti, inibiscono i motoneuroni, e il cervello riduce il comando.",
 "Per la caviglia, il risultato pratico è misurabile.",
 "Dopo un protocollo di affaticamento peggiorano il senso di posizione articolare e il controllo posturale in appoggio monopodalico, e in diversi studi la risposta dei peronei a un'inversione improvvisa diventa più lenta.",
 "È uno dei motivi per cui molte distorsioni avvengono nelle fasi finali della partita o dell'allenamento.",
 "Conclusione clinica: allenare la resistenza alla fatica dei peronei è prevenzione, non un dettaglio.",
])
scene('10-recupero-muscolo', 'fm', [
 "Quanto dura la fatica muscolare?",
 "Dipende dal meccanismo.",
 "La componente metabolica si recupera in pochi minuti: la fosfocreatina si ricostituisce per metà in circa trenta secondi e quasi del tutto in tre, cinque minuti.",
 "La fatica a bassa frequenza, legata al rilascio del calcio, può durare ore o giorni, soprattutto dopo lavoro eccentrico: il muscolo sembra recuperato, ma la forza ai bassi livelli di attivazione, quelli della stabilizzazione, resta ridotta.",
 "Il danno muscolare da esercizio, infine, con il dolore muscolare a insorgenza ritardata, ha un picco tra ventiquattro e settantadue ore e si risolve in circa una settimana.",
 "Tienilo a mente quando programmi: il peroneo può sembrarti fresco e non esserlo.",
])
scene('11-struttura-tendine', 'ft', [
 "Il tendine è un tessuto completamente diverso.",
 "È fatto per lo più di acqua e di collagene di tipo uno, organizzato in una gerarchia: molecole di tropocollagene, fibrille, fibre, fascicoli e, infine, il tendine intero.",
 "Ogni livello è avvolto da tessuto connettivo, e nel tratto retromalleolare i peronei hanno una vera guaina sinoviale.",
 "Tra le fibre vivono i tenociti, le cellule che sentono il carico e regolano la sintesi della matrice, immersi in proteoglicani che trattengono acqua.",
 "A riposo le fibre hanno un andamento ondulato, il crimp, che si distende appena il tendine viene messo in tensione.",
 "Il tendine è povero di vasi e di cellule: per questo si adatta e guarisce lentamente.",
])
scene('12-curva', 'ft', [
 "Guardiamo come risponde al carico.",
 "Nella curva sforzo deformazione, il primo tratto, la regione a piede, corrisponde alla distensione del crimp, fino a circa il due per cento di allungamento.",
 "Poi c'è la regione lineare, elastica: fino a circa il quattro per cento il tendine si comporta come una molla e restituisce energia.",
 "Oltre, compaiono microrotture delle fibrille, e tra l'otto e il dieci per cento si arriva alla rottura macroscopica.",
 "Il tendine è anche viscoelastico.",
 "Sotto carico costante si allunga lentamente, ed è lo scorrimento viscoso; ad allungamento costante la tensione cala, ed è il rilassamento; e a ogni ciclo dissipa un po' di energia in calore, ed è l'isteresi.",
])
scene('13-fatica-tendine', 'ft', [
 "E qui arriviamo alla fatica tendinea.",
 "Un tendine può rompersi anche con carichi molto inferiori a quello di rottura, se vengono ripetuti abbastanza volte.",
 "Ogni ciclo aggiunge un piccolo danno: fibrille che si piegano, matrice che si disorganizza, cellule che si deformano.",
 "Più alto è il carico, meno cicli servono per accumulare un danno critico.",
 "La differenza decisiva rispetto al muscolo è che questa fatica non la senti mentre lavori: non c'è un segnale immediato di cedimento.",
 "Il dolore compare dopo, tipicamente la sera o la mattina seguente.",
 "Ecco perché, nel tendine, si valuta sempre la risposta a ventiquattro ore.",
])
scene('14-bilancio-collagene', 'ft', [
 "Cosa succede dopo un allenamento?",
 "La sintesi di collagene aumenta e resta elevata per circa tre giorni, ma anche la degradazione aumenta, e lo fa prima.",
 "Nelle prime ventiquattro, trentasei ore il bilancio è negativo: il tendine è temporaneamente più vulnerabile.",
 "Solo dopo il bilancio diventa positivo, e si costruisce adattamento.",
 "Regola pratica: tra due sedute di carico tendineo intenso servono circa quarantotto, settantadue ore.",
 "E ricordalo: le vere modifiche strutturali del tendine richiedono mesi, non settimane.",
])
scene('15-continuum', 'ft', [
 "Quando il carico supera la capacità di adattamento, si entra nel continuum della tendinopatia, descritto da Cook e Purdam.",
 "Prima la fase reattiva: il tendine si ispessisce per un aumento di proteoglicani e di acqua; è irritabile, ma reversibile.",
 "Poi la fase di disorganizzazione, con la matrice in disordine e le prime neoformazioni vascolari.",
 "Infine la fase degenerativa, con aree di collagene disordinato e cellule morte, molto meno reversibile.",
 "Per i peronei c'è un fattore in più: la compressione contro il malleolo.",
 "Trazione e compressione insieme, specie in flessione dorsale con inversione, sono il carico più provocativo per questi tendini.",
])
scene('16-lesioni', 'les', [
 "Vediamo ora le lesioni principali.",
 "La tenosinovite e la tendinopatia: dolore e gonfiore lungo la guaina, dietro e sotto il malleolo.",
 "La lesione longitudinale del peroneo breve, la più frequente: il breve viene schiacciato tra il lungo e il perone, come tra un martello e un'incudine, e si fende per il lungo.",
 "La lesione del peroneo lungo, più rara, tipica attorno al cuboide e all'os peroneum.",
 "E l'instabilità dei tendini: se il retinacolo superiore cede, i tendini scavalcano il malleolo con uno scatto.",
 "È la sublussazione, o la lussazione.",
])
scene('17-lussazione', 'les', [
 "La lussazione avviene tipicamente con una flessione dorsale brusca mentre i peronei si contraggono con forza, come in una caduta sugli sci o in un cambio di direzione.",
 "Il retinacolo si stacca dal perone e i tendini scivolano in avanti, sopra il malleolo.",
 "Spesso viene scambiata per una semplice distorsione.",
 "Per le lesioni del breve si usa la classificazione di Sobel: dal grado uno, tendine appiattito, fino al grado quattro, fissurazione a tutto spessore più lunga di due centimetri.",
 "Per le lesioni di entrambi i tendini si usa la classificazione di Redfern e Myerson, che guida la scelta chirurgica.",
])
scene('18-rischio', 'les', [
 "Quali sono i fattori di rischio?",
 "Il piede cavo varo, che sposta il carico all'esterno e mette i peronei costantemente in tensione.",
 "L'instabilità laterale cronica di caviglia, spesso associata.",
 "Le varianti anatomiche che affollano il solco: un ventre muscolare del breve che scende troppo in basso, un muscolo accessorio come il peroneo quarto, un solco piatto o convesso, un tubercolo peroneale ipertrofico.",
 "Poi il carico: aumenti bruschi di volume, terreni irregolari o inclinati, e la fatica, che riduce la protezione dinamica.",
 "Infine i fattori sistemici: infiltrazioni di cortisone, alcuni antibiotici fluorochinolonici, il diabete e le malattie infiammatorie.",
])
scene('19-esame', 'val', [
 "Passiamo alla valutazione clinica.",
 "Nell'anamnesi cerca una distorsione recente o ripetuta, una sensazione di scatto o di cedimento, e un dolore posteriore al malleolo laterale che peggiora con l'attività.",
 "All'ispezione osserva il retropiede: un varo fa pensare a un piede cavo, da approfondire con il test del blocco di Coleman.",
 "Palpa tutto il decorso: dietro al malleolo, sul tubercolo peroneale, al cuboide, alla base del quinto metatarso.",
 "Testa l'eversione contro resistenza, in flessione plantare e in flessione dorsale, e la flessione plantare del primo raggio, per il peroneo lungo.",
 "Per l'instabilità chiedi un'eversione resistita in flessione dorsale, palpando il malleolo: senti se i tendini scavalcano.",
 "E non dimenticare i legamenti laterali, con il cassetto anteriore e il tilt talare.",
])
scene('20-strumenti', 'val', [
 "Gli esami strumentali completano il quadro.",
 "L'ecografia, anche dinamica, è ottima per vedere tenosinovite, fissurazioni e sublussazioni in tempo reale.",
 "La risonanza magnetica mostra bene le lesioni, ma attenzione all'artefatto dell'angolo magico, che può simulare una lesione dove il tendine curva attorno al malleolo.",
 "La radiografia serve per l'os peroneum, per le sue fratture e per la piccola avulsione ossea del retinacolo.",
 "E misura sempre: la forza in eversione con un dinamometro manuale, i sollevamenti sul tallone su una gamba, l'equilibrio dinamico.",
 "Saranno i tuoi riferimenti per decidere i passaggi di fase.",
 "Un segnale d'allarme: una perdita improvvisa di eversione, o uno spostamento dell'os peroneum in radiografia, fanno pensare a una rottura del lungo, da inviare allo specialista.",
])
scene('21-guarigione', 'tempi', [
 "Ora i tempi.",
 "Il tendine guarisce in tre fasi che si sovrappongono.",
 "La fase infiammatoria, nella prima settimana: coagulo, cellule infiammatorie, segnali di riparazione.",
 "La fase proliferativa, da pochi giorni fino a circa sei settimane: i fibroblasti producono molto collagene, ma di tipo tre, sottile e disorganizzato.",
 "La fase di rimodellamento, dalle sei settimane fino a un anno e oltre: il collagene diventa di tipo uno e si allinea lungo le linee di carico.",
 "Ed è proprio il carico progressivo a guidare questo allineamento.",
 "Un tendine che a sei settimane non fa più male non è ancora guarito: è solo all'inizio del rimodellamento.",
])
scene('22-tempi', 'tempi', [
 "Ecco i tempi indicativi, da usare come orientamento e non come regola.",
 "Un affaticamento, o un dolore muscolare ritardato: da due a sette giorni.",
 "Uno stiramento del ventre muscolare: da una a tre settimane se lieve, da tre a sei se moderato.",
 "Una tenosinovite o una tendinopatia reattiva: in genere da sei a dodici settimane.",
 "Una tendinopatia cronica: da tre a sei mesi di carico progressivo.",
 "Una lesione longitudinale parziale trattata in modo conservativo: circa tre mesi.",
 "Dopo una riparazione chirurgica del tendine o del retinacolo: tutore per circa sei settimane, e ritorno allo sport tra tre e sei mesi.",
 "In ogni caso decidono i criteri funzionali, non il calendario.",
])
scene('23-principi', 'riab', [
 "Prima degli esercizi, i principi.",
 "Primo: il riposo assoluto indebolisce il tendine. Serve carico, ma dosato.",
 "Secondo: usa il modello di monitoraggio del dolore, proposto da Silbernagel.",
 "Durante l'esercizio il modello accetta un dolore fino a cinque su dieci; molti clinici, nelle fasi iniziali, preferiscono restare sotto tre, quattro.",
 "Il dolore deve tornare al livello di partenza entro la mattina seguente, e non deve peggiorare di settimana in settimana.",
 "Terzo: progressione per fasi, dall'isometria all'isotonia, poi all'accumulo e restituzione di energia, e infine al gesto sportivo.",
 "Quarto: all'inizio evita le posizioni di compressione, cioè flessione dorsale e inversione estreme.",
 "Quinto: tratta tutta la catena, dal piede all'anca, e correggi i fattori di rischio, come l'instabilità e il piede cavo.",
])
scene('24-fase1', 'riab', [
 "Fase uno: proteggere e calmare, in genere le prime due settimane, o finché il tendine è molto reattivo.",
 "L'esercizio chiave è l'eversione isometrica.",
 "Da seduto, con il piede in posizione neutra, spingi il bordo esterno del piede contro un muro, senza che il piede si muova.",
 "Cinque ripetizioni da trenta, quarantacinque secondi, a un'intensità moderata e tollerata, anche ogni giorno.",
 "Aggiungi isometrie in flessione plantare, mobilità attiva nel range non doloroso, esercizi per i muscoli intrinseci del piede e, se serve, la cyclette.",
 "Le isometrie mantengono lo stimolo sul tendine senza scorrimento nella guaina; l'effetto antidolorifico, invece, varia da persona a persona.",
])
scene('25-fase2', 'riab', [
 "Fase due: la forza, con carichi isotonici, in genere dalla seconda alla sesta settimana, quando le isometrie sono ben tollerate.",
 "Eversione con elastico: il piede parte in leggera inversione e ruota verso l'esterno, tre secondi in salita e tre in discesa.",
 "Lavora anche in flessione plantare, per enfatizzare il peroneo lungo.",
 "Poi i sollevamenti sul tallone, con il carico spostato sull'avampiede interno, sotto l'alluce: è il peroneo lungo che abbassa il primo raggio.",
 "Si parte da tre serie da quindici e si progredisce verso carichi pesanti e lenti, tre o quattro serie da otto a dodici ripetizioni, a giorni alterni.",
 "Non dimenticare polpaccio, soleo e abduttori dell'anca.",
])
scene('26-fase3', 'riab', [
 "Fase tre: controllo neuromuscolare e propriocezione, che si sovrappone alla fase due.",
 "Appoggio monopodalico: trenta secondi a occhi aperti, poi a occhi chiusi, poi su una superficie instabile.",
 "Aggiungi perturbazioni: lanci di una palla, spinte, movimenti delle braccia o della gamba libera.",
 "Poi raggiungimenti in più direzioni, come nello Y balance, e piccoli piegamenti su una gamba.",
 "Questo tipo di allenamento riduce in modo significativo le recidive di distorsione.",
 "Inserisci anche lavoro in condizioni di fatica: equilibrio dopo un blocco di esercizi, per insegnare al sistema a proteggere la caviglia quando è stanca.",
])
scene('27-fase4', 'riab', [
 "Fase quattro: accumulo e restituzione di energia, in genere dalla sesta alla dodicesima settimana.",
 "Si inizia con i saltelli a piedi uniti sul posto, rigidi e reattivi, poi su una gamba sola.",
 "Poi i salti laterali sopra una linea, che caricano proprio i peronei, e i salti dello skater, con un atterraggio stabile.",
 "In parallelo, la progressione della corsa: alternanza di cammino e corsa, poi corsa continua, poi cambi di direzione e percorsi a otto.",
 "Due, al massimo tre sedute pliometriche a settimana, mai in giorni consecutivi, e sempre con il controllo della risposta a ventiquattro ore.",
])
scene('28-criteri', 'rts', [
 "Quando si torna allo sport? Quando i criteri sono soddisfatti.",
 "Nessun dolore durante e dopo l'attività specifica, e nessuna reazione il giorno dopo.",
 "Forza in eversione almeno al novanta per cento del lato sano.",
 "Sollevamenti sul tallone su una gamba, anche loro almeno al novanta per cento.",
 "Test di salto, come il side hop e l'otto saltato, almeno al novanta per cento.",
 "Equilibrio dinamico simmetrico, con una differenza inferiore a quattro centimetri nel raggiungimento anteriore.",
 "E la fiducia: la paura di una nuova distorsione va valutata, anche con questionari dedicati.",
 "Dopo il rientro, mantieni una o due sedute a settimana di forza e propriocezione.",
])
scene('29-sintesi', 'rts', [
 "Riassumiamo.",
 "Il muscolo si affatica in fretta e recupera in fretta, ma la fatica riduce la protezione della caviglia.",
 "Il tendine si affatica in silenzio, accumula danno ciclo dopo ciclo e si adatta in mesi.",
 "Dietro al malleolo i peronei subiscono trazione, compressione e attrito: è lì che si fende il breve e che cede il retinacolo.",
 "La guarigione segue la biologia: settimane per calmare, mesi per rimodellare.",
 "E la riabilitazione è carico progressivo, guidato dai criteri e dalla risposta a ventiquattro ore.",
 "Questa lezione ha uno scopo formativo: ogni caso va valutato da un professionista. Buon lavoro.",
])

project = {
  "version": "1.0",
  "meta": {"title": "Peronei: fatica muscolare, fatica tendinea, lesioni e riabilitazione",
           "description": "Video lezione 3D per fisioterapisti"},
  "settings": {
    "resolution": {"width": 1920, "height": 1080}, "fps": 30, "aspectRatio": "16:9",
    "fonts": [],
    "libraries": ["three", "./lib/fonts.css", "./lib/kit-core.js", "./lib/kit-anatomy.js", "./lib/kit-figure.js", "./lib/kit-micro.js"],
    "sceneLeadIn": 700, "sceneTail": 1100, "frameFormat": "jpeg", "jpegQuality": 93
  },
  "audio": {
    "tts": TTS,
    "backgroundMusic": {"src": "../../assets/music/ambient.mp3", "volume": 0.045, "fadeIn": 3000, "fadeOut": 4000},
    "loudnorm": -16
  },
  "subtitles": {"enabled": True, "style": "word-highlight", "position": "bottom", "fontSize": 29, "bottom": 34,
                "maxWidth": 1320, "maxWords": 13, "background": "rgba(6,9,18,0.72)", "color": "#ffffff",
                "dimColor": "rgba(255,255,255,0.55)", "fontWeight": 500, "radius": 14, "padding": "12px 26px"},
  "scenes": S
}
here = os.path.dirname(os.path.abspath(__file__))
json.dump(project, open(os.path.join(here, 'project.vforge.json'), 'w'), ensure_ascii=False, indent=2)
words = sum(len(s['narration'].split()) for s in S)
print(f"{len(S)} scenes, {words} words")
