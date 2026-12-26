"""What the user's own words choose. Plain code, so the LLM can't decide it for them."""

import re

from app.genie.wording import DEVANAGARI, normalise

OTHERS = re.compile(
    r"\b(?:alternatives?|(?:some|any)thing (?:else|different|other)"
    r"|(?:any|what|show|see) (?:\w+ )?others?\b(?! (?:allerg|question|problem|issue|change))"
    r"|(?:other|more|different|another) (?:\w+ )?(?:options?|dish(?:es)?|restaurants?|places?"
    r"|choices?|ideas?)|what else|(?:show|see|find) (?:me )?(?:some )?(?:more|another)"
    r"|cheaper"
    r"|(?:kuch|koi) (?:aur|or|alag|doosra|dusra|doosri|dusri)|aur (?:kuch|kya|options?|dikhao)"
    r"|(?:doosra|dusra|doosri|dusri) (?:\w+ )?(?:dikhao|batao|do)|aur sasta|sasta (?:dikhao|batao)"
    r"|(?:isse|usse|thoda) sasta|alternatives? dikhao)\b"
    r"|कुछ (?:और|अलग|दूसरा)|कोई (?:और|दूसरा)|और (?:कुछ|दिखाओ|दिखाइए|सस्ता|विकल्प)|विकल्प"
    r"|(?:इससे|उससे|थोड़ा) सस्ता|सस्ता (?:दिखाओ|बताओ)"
)
NOT_OTHERS = re.compile(
    r"\b(?:nothing|no) (?:else|other|more)\b"
    r"|\b(?:don t|dont|do not) (?:really )?(?:want|need|have) any(?:thing)? (?:else|other|more)\b"
    r"|\b(?:kuch aur|aur kuch) (?:nahi|nahin|mat)\b|(?:कुछ और|और कुछ) (?:नहीं|मत)"
)
CHEAPER = re.compile(r"\bcheaper\b|\bsast[aeio]\b|सस्त")
DELEGATES = re.compile(
    r"\b(?:you (?:choose|decide|pick|select)|your (?:choice|pick)|surprise me|up to you"
    r"|(?:choose|pick|decide) (?:one )?(?:for me|yourself)|whatever (?:you|they|is|s|looks)"
    r"|(?:anything|any one|any) (?:is |s )?(?:fine|ok|okay|good|works|will do)"
    r"|(?:tum|aap|app|tu) (?:hi |khud )?(?:choose|select|decide|chun|chuno|pick)\w*"
    r"|kuch bhi (?:chalega|le ao|mangwa\w*|de do|kar do)|apni (?:pasand|marzi)"
    r"|jo (?:\w+ )?(?:accha|acha|theek|sahi) (?:lage|ho))\b"
    r"|(?:आप|तुम) (?:ही |खुद )?(?:चुन|चुनो|चुनिए|चुनें|तय|पसंद)|कुछ भी (?:चलेगा|मँगा|मंगा|दे)"
    r"|अपनी (?:पसंद|मर्ज़ी|मर्जी)|जो (?:अच्छा|ठीक) लगे"
)
REMOVES = re.compile(
    r"\b(?:remove|delete|drop|cancel|clear|empty|without|take (?:\w+ ){0,3}(?:out|off)|zero|0"
    r"|don t want|no longer|hata\w*|nikal\w*|nahi chahiye|mat)\b|हटा|निकाल|नहीं चाहिए|मत"
)
KEEPS = re.compile(
    r"\b(?:don t|dont|do not|never|not)(?: \S+)? (?:remove|delete|drop|cancel|clear|empty|take)\w*"
    r"|\b(?:mat|nahi|nahin) (?:hata|nikal|cancel|remove|delete)\w*"
    r"|\b(?:hata\w*|nikal\w*|cancel|remove|delete)(?: kar\w*)? (?:mat|nahi|nahin)\b"
    r"|(?:हटा|निकाल)\S*(?: \S+)? (?:मत|नहीं)|मत (?:हटा|निकाल)\S*"
)
SWAPS = re.compile(
    r"\b(?:swap|replace|instead|change|switch|add|badal\w*|ki jagah|ke badle)\b|बदल|की जगह|के बदले"
)

ASKS_SWAP = re.compile(
    r"\b(?:swap|replace|instead|change|switch|badal\w*|ki jagah|ke badle)\b|बदल|की जगह|के बदले"
)
BESIDES = re.compile(r"\b(?:also|too|as well|along with|keep|bhi|saath|sath)\b|भी|साथ")

EVERYTHING = re.compile(r"\b(?:all|both|everything|every|each|sab|sabhi|dono)\b|सब|दोनों")
ADDS_MORE = re.compile(r"\b(?:what|anything) else\b|\baur (?:kya|kuch)\b|और (?:क्या|कुछ)")

ORDINALS = [
    "first 1st pehla pehli pahla pahli पहला पहली पहले",
    "second 2nd dusra doosra dusri doosri दूसरा दूसरी",
    "third 3rd teesra tisra teesri tisri तीसरा तीसरी",
    "fourth 4th chautha chauthi चौथा चौथी",
    "fifth 5th paanchva panchva paanchvi पाँचवा पांचवा पाँचवी",
]
ORDINALS = {word: place for place, words in enumerate(ORDINALS) for word in words.split()}
LAST = set("last aakhri akhri आखिरी आख़िरी".split())
BEST_BY = [
    (
        r"\b(?:cheapest|the cheaper|lowest price|sabse sast[aei]|sast[aei] wal[aei])\b"
        r"|सबसे सस्त[ाीे]|सस्त[ाीे] वाल[ाीे]",
        "price",
        min,
    ),
    (r"\b(?:fastest|quickest|sabse jaldi)\b|सबसे (?:जल्दी|तेज़|तेज)", "eta_minutes", min),
    (r"\b(?:(?:top|best|highest) rated|best rating|highest rating)\b", "rating", max),
    (r"\b(?:spiciest|hottest|sabse (?:teekh|tikh)[aei])\b|सबसे तीख[ाीे]", "spice_level", max),
    (r"\b(?:mildest|least spicy)\b", "spice_level", min),
]
FILLERS = set(
    "the a an one ones please pls i ll will d want take would like go with have get me give add "
    "order it that this dish option number no from in of to cart my yes yeah ok okay sure haan "
    "ha ji wala wali wale wahi woh wo vo yeh ye mujhe chahiye de do dedo dena kar karo kardo lao "
    "le lo lunga lungi add karo theek hai hi se ka ki ke ko for and let s us then swap "
    "हाँ हां जी वाला वाली वाले वही वह यह मुझे चाहिए दे दो कर करो करें जोड़ जोड़ो में से का की के को "
    "ठीक है".split()
)
NUMBERS = set("two three four five six do teen char paanch both दो तीन चार पाँच पांच".split())
SAYS_YES = set("yes yeah ok okay sure haan ha ji add take want हाँ हां".split())
NOT_NAMES = {*ORDINALS, *LAST, *FILLERS, *NUMBERS}
FIRST_FEW = re.compile(rf"\b(?:first|last) (?:\d|{'|'.join(NUMBERS)})\b")
OPTION_NUMBER = re.compile(r"(?:(?:option|number) )?(\d)")
CONSONANTS = dict(
    zip(
        "कखगघचछजझटठडढतथदधनपफबभमयरलवशषसहंँङञण", "kkggCCjjttddttddnpfbbnyrlvsssh" + "n" * 5, strict=True
    )
)
SAME_SOUND = str.maketrans({"w": "v", "z": "j", "q": "k", "m": "n"})
PAGE_SIZE = 5
VERSIONS = {"small", "regular", "medium", "large", "special", "combo"}


def wants_others(text: str) -> bool:
    plain = normalise(text)
    return bool(OTHERS.search(plain)) and not NOT_OTHERS.search(plain)


def wants_cheaper(text: str) -> bool:
    return bool(CHEAPER.search(normalise(text)))


def is_delegating(text: str) -> bool:
    return bool(DELEGATES.search(normalise(text)))


def is_about_everything(text: str) -> bool:
    return bool(EVERYTHING.search(normalise(text)))


def asks_to_swap(text: str) -> bool:
    return bool(ASKS_SWAP.search(normalise(text)))


def asks_to_remove(text: str) -> bool:
    return bool(REMOVES.search(KEEPS.sub(" ", normalise(text))))


def adds_besides(text: str) -> bool:
    """Whether the user wants the new dish as well, not in place of another."""
    return bool(BESIDES.search(normalise(text))) and not asks_to_swap(text)


def wants_more_dishes(text: str) -> bool:
    """Whether "what else?" asks for a dish besides the one in the cart, not instead of it."""
    return bool(ADDS_MORE.search(normalise(text)))


def is_plain_removal(text: str) -> bool:
    plain = normalise(text)
    return asks_to_remove(text) and not SWAPS.search(plain)


def get_words(text: str) -> set[str]:
    return set(normalise(text).split())


def get_name_words(name: str) -> set[str]:
    """Without the size, so that Masala Dosa (Large) is found as masala dosa."""
    return get_words(name) - VERSIONS


def match_words(words: set[str], known: set[str]) -> bool:
    """Whether each word is one of the known ones, or its plural."""
    return all(word in known or word.rstrip("s") in known for word in words)


def get_sounds(word: str) -> str:
    """The consonants of a word, alike for its Hindi and its English spelling."""
    if DEVANAGARI.search(word):
        letters = "".join(CONSONANTS.get(letter, "") for letter in word)
    else:
        letters = re.sub(r"c(?=[ei])", "s", word.replace("ch", "C").replace("ck", "k"))
        letters = letters.replace("ph", "f").replace("c", "k").translate(SAME_SOUND)
        letters = re.sub(r"(?<=[a-zC])h|y$|[aeiou]", "", letters)
    return re.sub(r"(.)\1+", r"\1", letters)


def says_words(query: str | None, text: str) -> bool:
    """Whether the user's own message holds these words, in either script."""
    plain, words = normalise(text), get_words(query or "")
    if all(word in plain for word in words):
        return True
    sounds = {get_sounds(word) for word in plain.split()}
    return bool(DEVANAGARI.search(plain)) and {get_sounds(word) for word in words} <= sounds


def is_whole_name(name: str, text: str) -> bool:
    return says_words(" ".join(get_name_words(name)), text)


def find_mentioned(names: dict[str, str], text: str) -> set[str]:
    """The ids of the dishes the message names, without those it could mean another one by."""
    said = get_words(text)
    matched = {}
    for dish_id, name in names.items():
        words = {word for word in get_words(name) if word in said or f"{word}s" in said}
        if words - VERSIONS:
            matched[dish_id] = (words, get_name_words(name) <= words)

    def is_certain(dish_id: str) -> bool:
        words, is_whole = matched[dish_id]
        others = [other for key, other in matched.items() if key != dish_id]
        return not any(
            words < other or (words == other and (is_other_whole or not is_whole))
            for other, is_other_whole in others
        )

    return {dish_id for dish_id in matched if is_certain(dish_id)}


def find_pick(text: str, options: list[dict]) -> dict | None:
    """The shown option the message picks, or None when it isn't certain."""
    plain = normalise(text)
    if "?" in text or FIRST_FEW.search(plain):
        return None
    rule = next((it for it in BEST_BY if re.search(it[0], plain)), None)
    words = (re.sub(rule[0], " ", plain) if rule else plain).split()
    named = {word for word in words if word not in NOT_NAMES and not word.isdecimal()}
    pool = [
        option
        for option in options
        if match_words(named, get_words(f"{option['name']} {option['restaurant_name']}"))
    ]
    places = {ORDINALS[word] for word in words if word in ORDINALS}
    if set(words) & LAST:
        places.add(len(pool) - 1)
    if found := OPTION_NUMBER.fullmatch(plain):
        places.add(int(found[1]) - 1)
    if not pool or len(places) > 1 or (places and rule):
        return None
    if places:
        place = places.pop()
        return pool[place] if 0 <= place < len(pool) else None
    if rule:
        _, field, choose = rule
        best = choose(option[field] for option in pool)
        return next(option for option in pool if option[field] == best)
    return pool[0] if len(pool) == 1 and (named or set(words) & SAYS_YES) else None


def find_named(options: list[dict], query: str | None, text: str) -> list[dict]:
    """The options that are the dish the user named, when `query` is their own words."""
    words = get_words(query or "")
    if not words or not says_words(query, text):
        return []
    named = [
        option
        for option in options
        if match_words(words, get_words(f"{option['name']} {option['restaurant_name']}"))
        and any(word in normalise(option["name"]) for word in words)
    ]
    if len(options) >= PAGE_SIZE and options[-1] in named:
        return named  # there may be more of them on the next page
    return [option for option in named if get_name_words(option["name"]) == words] or named
