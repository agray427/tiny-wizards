# Español: side by side with English

> **Needs review by a native speaker.**
> No one who speaks this language has checked it yet. The engine handles counts, gender and word order, but every word needs a person who speaks it to check it. See [How to review](#how-to-review).

Made by `npm run lang -- compare es` from `text/es.json`, `data/cards.json` and `data/decks.json`. Don't edit this page: change those files and run the command again. `npm test` fails when this page is out of date.

## How the sentences agree

Each language file says how its own words change. The engine passes each sentence the count and the gender of the words in it, and the language decides what to do with them. Every example below is a real line from a card in the game.

| What it shows | English | Español | How `text/es.json` says it |
| --- | --- | --- | --- |
| A count of 1 picks the singular word | Enters: make 1 Soldier (1/1). | Al entrar: crea 1 Soldado (1/1). | `Crea {n} {token} ({power}/{toughness}).`<br>`subtype.soldier` is `Soldado`, gender `m` |
| Any other count picks the plural | Make 2 Soldiers (1/1). | Crea 2 Soldados (1/1). | `Crea {n} {token} ({power}/{toughness}).`<br>`subtype.soldier` is `Soldado`, gender `m` |
| Counts in a sentence agree too | Enters: draw 1 card. | Al entrar: roba 1 carta. | `Roba {n} {n, plural, one {carta} other {cartas}}.` |
| "Life" is counted in some languages | Enters: an opponent loses 3 life and you get 3. | Al entrar: un oponente pierde 3 vidas y tú ganas 3. | `{who, upperfirst} {who_plural, select, true {pierden} other {pierde}} {n} {n, plural, one {vida} other {vidas}} y tú ganas {gain}.` |
| An article agrees with a feminine word | Destroy a creature. | Destruye una criatura. | `{thing_gender, select, f {una} other {un}} {thing}`<br>`type.creature` is `criatura`, gender `f` |
| An article agrees with a masculine word | Enters: zap a player for 2. | Al entrar: haz 2 de daño a un jugador. | `{thing_gender, select, f {una} other {un}} {thing}`<br>`object.player` is `jugador`, gender `m` |
| Describing words go where the language puts them | A creature you control bites a creature you don't control. The bite does damage equal to its power. | Una criatura que controlas muerde a una criatura que no controlas. El mordisco hace tanto daño como su fuerza. | `{what} {pre} {post}` |
| "This" agrees with what it points at | Pay {R}: this creature gets +1 power this turn. Repeat! | Paga {R}: esta criatura gana +1 de fuerza este turno. ¡Repite! | `{what_gender, select, f {esta} other {este}} {what}`<br>`type.creature` is `criatura`, gender `f` |
| Several things, then "they" | Turn up to 2 creatures sideways. They stay sideways through their next wake-up. | Gira de lado hasta 2 criaturas. Esas criaturas se quedan de lado hasta después de su próximo despertar. | `{who, upperfirst} {who_plural, select, true {se quedan} other {se queda}} de lado hasta después de su próximo despertar.` |
| A sentence inside a frame | Enters: you may put a creature card from your graveyard into your hand. | Al entrar: si quieres, pon una carta de criatura de tu cementerio en tu mano. | `Si quieres, {text, lowerfirst}` |
| Type words in the language's order | Basic Land | Tierra básica | `{types, upperfirst} {supertypes}` |
| Subtypes in the language's order | Creature · Human Knight | Criatura · Caballero humano | `_meta.subtype_order` is `last-first` |

Which counts are singular is the language's own rule: in Español, 0 is `other`, 1 is `one`, 2 is `other`, 5 is `other`. A word with no count (a phrase like "creatures you control") is plural.

## Cards

| English | Español |
| --- | --- |
| **Big Wind Spirit** *(Air Elemental)* | **Gran espíritu del viento** *(Elemental de aire)* |
| Creature · Spirit | Criatura · Espíritu |
| Flying | Vuela |
| 4/4 | 4/4 |
| **Kind Angel** *(Angel of Mercy)* | **Ángel amable** *(Ángel de piedad)* |
| Creature · Angel | Criatura · Ángel |
| Flying | Vuela |
| Enters: you get 3 life. | Al entrar: ganas 3 vidas. |
| 3/3 | 3/3 |
| **Knight and Helper** *(Attended Knight)* | **Caballero y ayudante** *(Caballero asistente)* |
| Creature · Human Knight | Criatura · Caballero humano |
| First Strike | Daña primero |
| Enters: make 1 Soldier (1/1). | Al entrar: crea 1 Soldado (1/1). |
| 2/2 | 2/2 |
| **Centaur** *(Centaur Courser)* | **Centauro** *(Cazador centauro)* |
| Creature · Centaur Warrior | Criatura · Guerrero centauro |
| 3/3 | 3/3 |
| **Child of Night** | **Hijo de la noche** |
| Creature · Vampire | Criatura · Vampiro |
| Lifelink | Vínculo vital |
| 2/1 | 2/1 |
| **Thinking Cloud** *(Cloudkin Seer)* | **Nube que piensa** *(Vidente nimboide)* |
| Creature · Spirit Wizard | Criatura · Mago espíritu |
| Flying | Vuela |
| Enters: draw 1 card. | Al entrar: roba 1 carta. |
| 2/1 | 2/1 |
| **Huge Dinosaur** *(Colossal Dreadmaw)* | **Dinosaurio enorme** *(Fauces pavorosas colosal)* |
| Creature · Dinosaur | Criatura · Dinosaurio |
| Trample | Arrolla |
| 6/6 | 6/6 |
| **Front Soldier** *(Elite Vanguard)* | **Soldado del frente** *(Vanguardia de élite)* |
| Creature · Human Soldier | Criatura · Soldado humano |
| 2/1 | 2/1 |
| **Forest** | **Bosque** |
| Basic Land | Tierra básica |
| Tap for green mana. | Gírala para tener maná verde. |
| **Frost Breath** | **Aliento escarchado** |
| Instant | Instantáneo |
| Turn up to 2 creatures sideways. They stay sideways through their next wake-up. | Gira de lado hasta 2 criaturas. Esas criaturas se quedan de lado hasta después de su próximo despertar. |
| **Baby Dragon** *(Furnace Whelp)* | **Dragón bebé** *(Cría del horno)* |
| Creature · Dragon | Criatura · Dragón |
| Flying | Vuela |
| Pay {R}: this creature gets +1 power this turn. Repeat! | Paga {R}: esta criatura gana +1 de fuerza este turno. ¡Repite! |
| 2/2 | 2/2 |
| **Stomping Beast** *(Garruk's Companion)* | **Bestia que pisa fuerte** *(Compañero de Garruk)* |
| Creature · Beast | Criatura · Bestia |
| Trample | Arrolla |
| 3/2 | 3/2 |
| **Giant Growth** | **Crecimiento gigante** |
| Instant | Instantáneo |
| A creature gets +3/+3 this turn. | Una criatura gana +3/+3 este turno. |
| **Giant Spider** | **Araña gigante** |
| Creature · Spider | Criatura · Araña |
| Reach | Alcance |
| 2/4 | 2/4 |
| **Gravedigger** | **Sepulturero** |
| Creature · Zombie | Criatura · Zombi |
| Enters: you may put a creature card from your graveyard into your hand. | Al entrar: si quieres, pon una carta de criatura de tu cementerio en tu mano. |
| 2/2 | 2/2 |
| **Hill Giant** | **Gigante de las colinas** |
| Creature · Giant | Criatura · Gigante |
| 3/3 | 3/3 |
| **Island** | **Isla** |
| Basic Land | Tierra básica |
| Tap for blue mana. | Gírala para tener maná azul. |
| **Armored Beast** *(Leatherback Baloth)* | **Bestia acorazada** *(Báloth lomo de cuero)* |
| Creature · Beast | Criatura · Bestia |
| 4/5 | 4/5 |
| **Lightning Strike** | **Descarga de rayos** |
| Instant | Instantáneo |
| Zap any target for 3. | Haz 3 de daño a cualquier objetivo. |
| **Elephant Soldier** *(Loxodon Line Breaker)* | **Elefante soldado** *(Loxodón rompelíneas)* |
| Creature · Elephant Soldier | Criatura · Soldado elefante |
| 3/2 | 3/2 |
| **Mist Raven** | **Cuervo de niebla** |
| Creature · Bird | Criatura · Pájaro |
| Flying | Vuela |
| Enters: send a creature back to its owner's hand. | Al entrar: devuelve una criatura a la mano de su dueño. |
| 2/2 | 2/2 |
| **Mountain** | **Montaña** |
| Basic Land | Tierra básica |
| Tap for red mana. | Gírala para tener maná rojo. |
| **Destroy!** *(Murder)* | **¡Destruye!** *(Asesinato)* |
| Instant | Instantáneo |
| Destroy a creature. | Destruye una criatura. |
| **Plains** | **Llanura** |
| Basic Land | Tierra básica |
| Tap for white mana. | Gírala para tener maná blanco. |
| **Bite** *(Rabid Bite)* | **Mordisco** *(Mordisco rabioso)* |
| Sorcery | Conjuro |
| A creature you control bites a creature you don't control. The bite does damage equal to its power. | Una criatura que controlas muerde a una criatura que no controlas. El mordisco hace tanto daño como su fuerza. |
| **Raise the Alarm** | **Dar la alarma** |
| Instant | Instantáneo |
| Make 2 Soldiers (1/1). | Crea 2 Soldados (1/1). |
| **Shivan Dragon** | **Dragón shivano** |
| Creature · Dragon | Criatura · Dragón |
| Flying | Vuela |
| Pay {R}: this creature gets +1 power this turn. Repeat! | Paga {R}: esta criatura gana +1 de fuerza este turno. ¡Repite! |
| 5/5 | 5/5 |
| **Shock** | **Choque** |
| Instant | Instantáneo |
| Zap any target for 2. | Haz 2 de daño a cualquier objetivo. |
| **Soldier** | **Soldado** |
| Token · Creature · Soldier | Ficha · Criatura · Soldado |
| 1/1 | 1/1 |
| **Storm Crow** | **Cuervo de la tempestad** |
| Creature · Bird | Criatura · Pájaro |
| Flying | Vuela |
| 1/2 | 1/2 |
| **Suntail Hawk** | **Halcón colasol** |
| Creature · Bird | Criatura · Pájaro |
| Flying | Vuela |
| 1/1 | 1/1 |
| **Swamp** | **Pantano** |
| Basic Land | Tierra básica |
| Tap for black mana. | Gírala para tener maná negro. |
| **Thundering Giant** | **Gigante descomunal** |
| Creature · Giant | Criatura · Gigante |
| Haste | Prisa |
| 4/3 | 4/3 |
| **Poison Rat** *(Typhoid Rats)* | **Rata venenosa** *(Ratas tifoideas)* |
| Creature · Rat | Criatura · Rata |
| Deathtouch | Toque mortal |
| 1/1 | 1/1 |
| **Go Back Home!** *(Unsummon)* | **¡Vuelve a casa!** *(Anular invocación)* |
| Instant | Instantáneo |
| Send a creature back to its owner's hand. | Devuelve una criatura a la mano de su dueño. |
| **Sneaky Vampire** *(Vampire Interloper)* | **Vampiro sigiloso** *(Vampiro entrometido)* |
| Creature · Vampire Scout | Criatura · Explorador vampiro |
| Flying, Can't Block | Vuela, No puede bloquear |
| 2/1 | 2/1 |
| **Noble Vampire** *(Vampire Sovereign)* | **Vampiro noble** *(Soberana vampira)* |
| Creature · Vampire Noble | Criatura · Noble vampiro |
| Flying | Vuela |
| Enters: an opponent loses 3 life and you get 3. | Al entrar: un oponente pierde 3 vidas y tú ganas 3. |
| 3/4 | 3/4 |
| **Fire Lizard** *(Viashino Pyromancer)* | **Lagarto de fuego** *(Piromante viashino)* |
| Creature · Lizard Wizard | Criatura · Mago lagarto |
| Enters: zap a player for 2. | Al entrar: haz 2 de daño a un jugador. |
| 2/1 | 2/1 |
| **Zombie** *(Walking Corpse)* | **Zombi** *(Cadáver ambulante)* |
| Creature · Zombie | Criatura · Zombi |
| 2/2 | 2/2 |
| **Wind Drake** | **Draco del viento** |
| Creature · Drake | Criatura · Draco |
| Flying | Vuela |
| 2/2 | 2/2 |

## Decks

| English | Español |
| --- | --- |
| **White Deck** Brave soldiers and flying friends. Make more soldiers and get life. | **Mazo blanco** Soldados valientes y amigos que vuelan. Crea más soldados y gana vidas. |
| **Blue Deck** Flyers that rule the sky. Send creatures home or freeze them. | **Mazo azul** Seres que vuelan y mandan en el cielo. Manda criaturas a casa o congélalas. |
| **Black Deck** Vampires, rats and zombies. Destroy creatures and dig up your own. | **Mazo negro** Vampiros, ratas y zombis. Destruye criaturas y desentierra las tuyas. |
| **Red Deck** Fire, giants and dragons. Zap creatures and players. | **Mazo rojo** Fuego, gigantes y dragones. Haz daño a criaturas y jugadores. |
| **Green Deck** Big beasts that stomp. Make a creature bigger or bite. | **Mazo verde** Bestias grandes que pisan fuerte. Haz más grande a una criatura o muerde. |

## Type words

The Magic words on the cards, and the Español for each. Types keep their Magic meaning; a subtype may be renamed to something a child knows.

| Magic | English (1 / more) | Español (1 / more) | Gender |
| --- | --- | --- | --- |
| Angel | Angel / Angels | Ángel / Ángeles | `m` |
| Beast | Beast / Beasts | Bestia / Bestias | `f` |
| Bird | Bird / Birds | Pájaro / Pájaros | `m` |
| Centaur | Centaur / Centaurs | Centauro / Centauros | `m` |
| Dinosaur | Dinosaur / Dinosaurs | Dinosaurio / Dinosaurios | `m` |
| Dragon | Dragon / Dragons | Dragón / Dragones | `m` |
| Drake | Drake / Drakes | Draco / Dracos | `m` |
| Elemental | Spirit / Spirits | Espíritu / Espíritus | `m` |
| Elephant | Elephant / Elephants | Elefante / Elefantes | `m` |
| Giant | Giant / Giants | Gigante / Gigantes | `m` |
| Human | Human / Humans | Humano / Humanos | `m` |
| Knight | Knight / Knights | Caballero / Caballeros | `m` |
| Lizard | Lizard / Lizards | Lagarto / Lagartos | `m` |
| Noble | Noble / Nobles | Noble / Nobles | `m` |
| Rat | Rat / Rats | Rata / Ratas | `f` |
| Scout | Scout / Scouts | Explorador / Exploradores | `m` |
| Soldier | Soldier / Soldiers | Soldado / Soldados | `m` |
| Spider | Spider / Spiders | Araña / Arañas | `f` |
| Vampire | Vampire / Vampires | Vampiro / Vampiros | `m` |
| Warrior | Warrior / Warriors | Guerrero / Guerreros | `m` |
| Wizard | Wizard / Wizards | Mago / Magos | `m` |
| Zombie | Zombie / Zombies | Zombi / Zombis | `m` |
| Basic | basic / basics | básica / básicas |   |
| Token | token / tokens | ficha / fichas | `f` |
| Creature | creature / creatures | criatura / criaturas | `f` |
| Instant | instant / instants | instantáneo / instantáneos | `m` |
| Land | land / lands | tierra / tierras | `f` |
| Sorcery | sorcery / sorceries | conjuro / conjuros | `m` |
| card | card / cards | carta / cartas | `f` |
| player | player / players | jugador / jugadores | `m` |
| opponent | opponent / opponents | oponente / oponentes | `m` |

## Every line

Each line of `text/es.json` next to the English it translates. The `{...}` parts are filled in by the game: keep them, and use the forms your language needs.

| Key | English | Español |
| --- | --- | --- |
| `ability.bite` | `{src, upperfirst} bites {to}. The bite does damage equal to its power.` | `{src, upperfirst} muerde a {to}. El mordisco hace tanto daño como su fuerza.` |
| `ability.bounce` | `Send {who} back to {who_plural, select, true {their owners' hands} other {its owner's hand}}.` | `Devuelve {who} a la mano de {who_plural, select, true {sus dueños} other {su dueño}}.` |
| `ability.destroy` | `Destroy {who}.` | `Destruye {who}.` |
| `ability.dig_up` | `Put {what} from your graveyard into your hand.` | `Pon {what} de tu cementerio en tu mano.` |
| `ability.drain` | `{who, upperfirst} {who_plural, select, true {lose} other {loses}} {n} life and you get {gain}.` | `{who, upperfirst} {who_plural, select, true {pierden} other {pierde}} {n} {n, plural, one {vida} other {vidas}} y tú ganas {gain}.` |
| `ability.draw` | `Draw {n} {n, plural, one {card} other {cards}}.` | `Roba {n} {n, plural, one {carta} other {cartas}}.` |
| `ability.fire_breath` | `Pay {mana, mana}: {who} gets +{n} power this turn. Repeat!` | `Paga {mana, mana}: {who} gana +{n} de fuerza este turno. ¡Repite!` |
| `ability.freeze` | `{who, upperfirst} {who_plural, select, true {stay} other {stays}} sideways through {who_plural, select, true {their} other {its}} next wake-up.` | `{who, upperfirst} {who_plural, select, true {se quedan} other {se queda}} de lado hasta después de su próximo despertar.` |
| `ability.gain_life` | `{who_id, select, you {You get {n} life.} other {{who, upperfirst} gets {n} life.}}` | `{who_id, select, you {Ganas {n} {n, plural, one {vida} other {vidas}}.} other {{who, upperfirst} gana {n} {n, plural, one {vida} other {vidas}}.}}` |
| `ability.land_mana` | `Tap for {n, plural, =1 {} other {# }}{color} mana.` | `Gírala para tener {n, plural, =1 {} other {# de }}maná {color}.` |
| `ability.pump` | `{who, upperfirst} {who_plural, select, true {get} other {gets}} {mod} {dur}.` | `{who, upperfirst} {who_plural, select, true {ganan} other {gana}} {mod} {dur}.` |
| `ability.tap` | `Turn {who} sideways.` | `Gira de lado {who}.` |
| `ability.tokens` | `Make {n} {token} ({power}/{toughness}).` | `Crea {n} {token} ({power}/{toughness}).` |
| `ability.zap` | `Zap {to} for {n}.` | `Haz {n} de daño a {to}.` |
| `adjective.type` | `{kind}` | `de {kind}` |
| `color.b` | `black` | `negro` |
| `color.g` | `green` | `verde` |
| `color.r` | `red` | `rojo` |
| `color.u` | `blue` | `azul` |
| `color.w` | `white` | `blanco` |
| `credit.illus` | `Illus. {artist}` | `Ilus. {artist}` |
| `credit.legal` | `™ & © WotC` | `™ & © WotC` |
| `duration.until_end_of_turn` | `this turn` | `este turno` |
| `filter.you_control` | `you control` | `que controlas` |
| `filter.you_dont_control` | `you don't control` | `que no controlas` |
| `frame.activated` | `{cost, upperfirst}: {text}` | `{cost, upperfirst}: {text}` |
| `frame.may` | `You may {text, lowerfirst}` | `Si quieres, {text, lowerfirst}` |
| `frame.mode` | `• {text}` | `• {text}` |
| `keyword.cant_block` | `Can't Block` | `No puede bloquear` |
| `keyword.deathtouch` | `Deathtouch` | `Toque mortal` |
| `keyword.first_strike` | `First Strike` | `Daña primero` |
| `keyword.flying` | `Flying` | `Vuela` |
| `keyword.haste` | `Haste` | `Prisa` |
| `keyword.lifelink` | `Lifelink` | `Vínculo vital` |
| `keyword.reach` | `Reach` | `Alcance` |
| `keyword.trample` | `Trample` | `Arrolla` |
| `object.card` | `{n, plural, one {card} other {cards}}` | `{n, plural, one {carta} other {cartas}}` |
| `object.card_type` | `{kind}` | `{kind}` |
| `object.opponent` | `{n, plural, one {opponent} other {opponents}}` | `{n, plural, one {oponente} other {oponentes}}` |
| `object.player` | `{n, plural, one {player} other {players}}` | `{n, plural, one {jugador} other {jugadores}}` |
| `phrase.phrase` | `{pre} {what} {post}` | `{what} {pre} {post}` |
| `ref.any_target_item` | `{kind, indefinite}` | `{kind_gender, select, f {una} other {un}} {kind}` |
| `ref.label.any_target` | `Any target` | `Cualquier objetivo` |
| `ref.label.bite` | `Bite` | `Morder` |
| `ref.label.bounce` | `Go back home` | `Volver a casa` |
| `ref.label.cant_block` | `Can't block` | `No puede bloquear` |
| `ref.label.cost` | `Cost` | `Coste` |
| `ref.label.creature` | `Creature` | `Criatura` |
| `ref.label.deathtouch` | `Deathtouch` | `Toque mortal` |
| `ref.label.destroy` | `Destroy` | `Destruir` |
| `ref.label.dig_up` | `Dig up` | `Desenterrar` |
| `ref.label.drain` | `Drain` | `Drenar` |
| `ref.label.draw` | `Draw` | `Robar` |
| `ref.label.enters` | `Enters:` | `Al entrar:` |
| `ref.label.fire_breath` | `Fire breath` | `Aliento de fuego` |
| `ref.label.first_strike` | `First strike` | `Daña primero` |
| `ref.label.flying` | `Flying` | `Vuela` |
| `ref.label.freeze` | `Freeze` | `Congelar` |
| `ref.label.grow` | `Grow` | `Crecer` |
| `ref.label.haste` | `Haste` | `Prisa` |
| `ref.label.heal` | `Get life` | `Ganar vidas` |
| `ref.label.instant` | `Instant` | `Instantáneo` |
| `ref.label.land` | `Land` | `Tierra` |
| `ref.label.lifelink` | `Lifelink` | `Vínculo vital` |
| `ref.label.pt` | `Power / toughness` | `Fuerza / resistencia` |
| `ref.label.reach` | `Reach` | `Alcance` |
| `ref.label.real_name` | `Small tab` | `Pestaña pequeña` |
| `ref.label.self` | `This card` | `Esta carta` |
| `ref.label.soldier` | `Make` | `Crear` |
| `ref.label.sorcery` | `Sorcery` | `Conjuro` |
| `ref.label.trample` | `Trample` | `Arrolla` |
| `ref.label.zap` | `Zap` | `Hacer daño` |
| `ref.page` | `{page} of {pages} · for grown-ups` | `{page} de {pages} · para adultos` |
| `ref.section.actions` | `What it does` | `Qué hace` |
| `ref.section.keywords` | `Always on` | `Siempre activo` |
| `ref.section.parts` | `Card parts` | `Partes de la carta` |
| `ref.section.timing` | `When` | `Cuándo` |
| `ref.section.turn` | `Your turn` | `Tu turno` |
| `ref.section.types` | `Card types` | `Tipos de carta` |
| `ref.step.1` | `Wake up` | `Despertar` |
| `ref.step.2` | `Draw` | `Robar` |
| `ref.step.3` | `Land` | `Tierra` |
| `ref.step.4` | `Play` | `Jugar` |
| `ref.step.5` | `Fight` | `Pelear` |
| `ref.step.6` | `Done` | `Fin` |
| `ref.text.any_target` | `{list, upperfirst}.` | `{list, upperfirst}.` |
| `ref.text.bite` | `Your creature hits theirs for its power. Yours takes no damage.` | `Tu criatura golpea a la otra con su fuerza. La tuya no recibe daño.` |
| `ref.text.bounce` | `The creature goes back to its owner's hand.` | `La criatura vuelve a la mano de su dueño.` |
| `ref.text.cant_block` | `It can attack, but never block.` | `Puede atacar, pero nunca bloquear.` |
| `ref.text.cost` | `Tap this much mana to play it. Each dot must be that colour.` | `Paga esta cantidad de maná para jugarla. Cada punto debe ser de ese color.` |
| `ref.text.creature` | `Stays in play. Can attack from your next turn. Can block any time.` | `Se queda en juego. Puede atacar desde tu próximo turno. Puede bloquear siempre.` |
| `ref.text.deathtouch` | `Any damage it does to a creature destroys it.` | `Cualquier daño que le haga a una criatura la destruye.` |
| `ref.text.destroy` | `The creature goes to its owner's graveyard.` | `La criatura va al cementerio de su dueño.` |
| `ref.text.dig_up` | `Put a creature card from your graveyard into your hand.` | `Pon una carta de criatura de tu cementerio en tu mano.` |
| `ref.text.drain` | `They lose that much life and you get that much.` | `El otro pierde esa cantidad de vidas y tú ganas lo mismo.` |
| `ref.text.draw` | `Take cards from the top of your deck.` | `Toma cartas de arriba de tu mazo.` |
| `ref.text.enters` | `Happens once, when the creature comes into play.` | `Pasa una vez, cuando la criatura entra en juego.` |
| `ref.text.fire_breath` | `Pay the mana for +1 power this turn. Pay again for more.` | `Paga el maná para tener +1 de fuerza este turno. Paga otra vez para más.` |
| `ref.text.first_strike` | `Hits first in a fight. If that wins, it takes no damage.` | `Golpea primero en una pelea. Si así gana, no recibe daño.` |
| `ref.text.flying` | `Only creatures with flying or reach can block it.` | `Solo la pueden bloquear criaturas que vuelan o tienen alcance.` |
| `ref.text.freeze` | `Turn it sideways. It stays that way through its next wake-up.` | `Ponla de lado. Se queda así hasta después de su próximo despertar.` |
| `ref.text.grow` | `Bigger until the end of the turn.` | `Más grande hasta el final del turno.` |
| `ref.text.haste` | `Can attack the turn it comes out.` | `Puede atacar el mismo turno en que sale.` |
| `ref.text.heal` | `Add that much to your life.` | `Suma esa cantidad a tus vidas.` |
| `ref.text.instant` | `Play it any time, even on their turn. Then it goes to your graveyard.` | `Juégalo cuando quieras, incluso en el turno del otro. Luego va a tu cementerio.` |
| `ref.text.land` | `Play one each turn. Tap it for one mana of its colour.` | `Juega una en cada turno. Gírala para tener un maná de su color.` |
| `ref.text.lifelink` | `Damage it does also gives you that much life.` | `El daño que hace también te da esa cantidad de vidas.` |
| `ref.text.pt` | `Damage it deals / damage it can take in one turn.` | `El daño que hace / el daño que aguanta en un turno.` |
| `ref.text.reach` | `Can block creatures with flying.` | `Puede bloquear criaturas que vuelan.` |
| `ref.text.real_name` | `The real Magic name, if we gave it a simpler one.` | `El nombre real de Magic, si le dimos uno más fácil.` |
| `ref.text.self` | `The words mean the card they are on.` | `Las palabras hablan de la carta en la que están.` |
| `ref.text.soldier` | `Put that many token cards into play as creatures.` | `Pon en juego esa cantidad de fichas, como criaturas.` |
| `ref.text.sorcery` | `Play it on your own turn only. Then it goes to your graveyard.` | `Juégalo solo en tu turno. Luego va a tu cementerio.` |
| `ref.text.trample` | `Damage beyond what its blocker can take hits the player.` | `El daño que su bloqueador no aguanta golpea al jugador.` |
| `ref.text.turn` | `Wake up: straighten your sideways cards. Done: damage on creatures goes away.` | `Despertar: endereza tus cartas que están de lado. Fin: el daño de las criaturas se va.` |
| `ref.text.zap` | `Deals that much damage.` | `Hace esa cantidad de daño.` |
| `ref.title` | `Helper card` | `Carta de ayuda` |
| `self.name` | `this card` | `esta carta` |
| `self.this` | `this {what}` | `{what_gender, select, f {esta} other {este}} {what}` |
| `subtype.angel` | `{n, plural, one {Angel} other {Angels}}` | `{n, plural, one {Ángel} other {Ángeles}}` |
| `subtype.beast` | `{n, plural, one {Beast} other {Beasts}}` | `{n, plural, one {Bestia} other {Bestias}}` |
| `subtype.bird` | `{n, plural, one {Bird} other {Birds}}` | `{n, plural, one {Pájaro} other {Pájaros}}` |
| `subtype.centaur` | `{n, plural, one {Centaur} other {Centaurs}}` | `{n, plural, one {Centauro} other {Centauros}}` |
| `subtype.dinosaur` | `{n, plural, one {Dinosaur} other {Dinosaurs}}` | `{n, plural, one {Dinosaurio} other {Dinosaurios}}` |
| `subtype.dragon` | `{n, plural, one {Dragon} other {Dragons}}` | `{n, plural, one {Dragón} other {Dragones}}` |
| `subtype.drake` | `{n, plural, one {Drake} other {Drakes}}` | `{n, plural, one {Draco} other {Dracos}}` |
| `subtype.elemental` | `{n, plural, one {Spirit} other {Spirits}}` | `{n, plural, one {Espíritu} other {Espíritus}}` |
| `subtype.elephant` | `{n, plural, one {Elephant} other {Elephants}}` | `{n, plural, one {Elefante} other {Elefantes}}` |
| `subtype.giant` | `{n, plural, one {Giant} other {Giants}}` | `{n, plural, one {Gigante} other {Gigantes}}` |
| `subtype.human` | `{n, plural, one {Human} other {Humans}}` | `{n, plural, one {Humano} other {Humanos}}` |
| `subtype.knight` | `{n, plural, one {Knight} other {Knights}}` | `{n, plural, one {Caballero} other {Caballeros}}` |
| `subtype.lizard` | `{n, plural, one {Lizard} other {Lizards}}` | `{n, plural, one {Lagarto} other {Lagartos}}` |
| `subtype.noble` | `{n, plural, one {Noble} other {Nobles}}` | `{n, plural, one {Noble} other {Nobles}}` |
| `subtype.rat` | `{n, plural, one {Rat} other {Rats}}` | `{n, plural, one {Rata} other {Ratas}}` |
| `subtype.scout` | `{n, plural, one {Scout} other {Scouts}}` | `{n, plural, one {Explorador} other {Exploradores}}` |
| `subtype.soldier` | `{n, plural, one {Soldier} other {Soldiers}}` | `{n, plural, one {Soldado} other {Soldados}}` |
| `subtype.spider` | `{n, plural, one {Spider} other {Spiders}}` | `{n, plural, one {Araña} other {Arañas}}` |
| `subtype.vampire` | `{n, plural, one {Vampire} other {Vampires}}` | `{n, plural, one {Vampiro} other {Vampiros}}` |
| `subtype.warrior` | `{n, plural, one {Warrior} other {Warriors}}` | `{n, plural, one {Guerrero} other {Guerreros}}` |
| `subtype.wizard` | `{n, plural, one {Wizard} other {Wizards}}` | `{n, plural, one {Mago} other {Magos}}` |
| `subtype.zombie` | `{n, plural, one {Zombie} other {Zombies}}` | `{n, plural, one {Zombi} other {Zombis}}` |
| `supertype.basic` | `{n, plural, one {basic} other {basics}}` | `{n, plural, one {básica} other {básicas}}` |
| `supertype.token` | `{n, plural, one {token} other {tokens}}` | `{n, plural, one {ficha} other {fichas}}` |
| `target.any_target` | `[[any_target]] any target` | `[[any_target]] cualquier objetivo` |
| `target.target` | `{thing, indefinite}` | `{thing_gender, select, f {una} other {un}} {thing}` |
| `target.up_to` | `up to {n} {thing}` | `hasta {n} {thing}` |
| `trigger.enters` | `Enters: {text, lowerfirst}` | `Al entrar: {text, lowerfirst}` |
| `type.creature` | `{n, plural, one {creature} other {creatures}}` | `{n, plural, one {criatura} other {criaturas}}` |
| `type.instant` | `{n, plural, one {instant} other {instants}}` | `{n, plural, one {instantáneo} other {instantáneos}}` |
| `type.land` | `{n, plural, one {land} other {lands}}` | `{n, plural, one {tierra} other {tierras}}` |
| `type.sorcery` | `{n, plural, one {sorcery} other {sorceries}}` | `{n, plural, one {conjuro} other {conjuros}}` |
| `type_line.land` | `{supertypes, upperfirst} {types, upperfirst}` | `{types, upperfirst} {supertypes}` |
| `who.it` | `it` | `esa carta` |
| `who.self` | `{who}` | `{who}` |
| `who.target` | `{who}` | `{who}` |
| `who.they` | `they` | `esas criaturas` |
| `who.you` | `you` | `tú` |

## How to review

1. Read the [Cards](#cards). Would a parent read this to a three-year-old? Is it correct Español?
2. To change a line, find its key under [Every line](#every-line) and edit it in `text/es.json`. A card or deck name is in `data/cards.json` or `data/decks.json`, next to `"en"`.
3. Run `npm run lang -- stamp es`, `npm run lang -- compare es` and `npm run golden`, then `npm test`.
4. When it all reads well, set `"review": { "status": "reviewed", "by": "your name" }` in the `_meta` of `text/es.json`.

Questions for the reviewer:

- Keyword names follow Spanish Magic cards (Vuela, Alcance, Daña primero, Toque mortal, Vínculo vital, Arrolla, Prisa). Are they easy enough for small children, or should some be simpler words?
- "Gira de lado" is used for tapping (the English cards say "turn sideways"). Spanish Magic says "gira". Is "de lado" clear to a child?
- Some subtypes use a child's word instead of the Magic word: Mago (Magic says Hechicero), Pájaro (Magic says Ave). Keep them, or use the Magic words?
- "Haz 3 de daño a cualquier objetivo" stands for the English action "Zap". Is there a short, fun verb a child would say instead?
- Life is counted in lives ("ganas 3 vidas"), as Spanish Magic does. Does it read well with 1 ("1 vida")?
- A card that keeps its Magic name in English keeps its Spanish Magic name too, from the newest Spanish printing (Choque, Halcón colasol, Gigante descomunal). Is any of them too hard for a small child? If so, give it a kid name in data/cards.json.
