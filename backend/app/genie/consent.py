"""What the user's own words allow Genie to do. Plain code, so a fooled LLM can't decide it."""

import re

from app.genie.choice import BEST_BY, NOT_NAMES, ORDINALS, find_mentioned, get_words
from app.genie.limits import RUPEES
from app.genie.wording import normalise, read_reply

NEVER = r"(?:don t|dont|do not|never|not|no need to|without)"
NEVER_AFTER = r"(?:mat|nahi|nahin|मत|नहीं|न)"

ADDS = (
    r"(?:add\w*|get|gimme|give|take|buy|bring|include"
    r"|want(?! to (?:know|see|ask|check|cancel|track))"
    r"|need|like|(?:i|we) ll have|(?:can|could) (?:i|we) have|go (?:with|for)|make it|swap|replace"
    r"|change|switch|instead|another|more(?! (?:about|info\w*|details?))|again|repeat|pick|choose"
    r"|(?<!my )(?<!the )(?<!our )(?<!this )(?<!that )(?<!last )(?<!mera )(?<!hamara )"
    r"order(?! (?:status|number|id|history|placed|late|is|was|ka|ki|kab|kahan|kidhar))"
    r"|ch[ai]+h?iye|mangwa\w*|manga\w*|(?:de|le|daal|dal|bhej) (?:do|lo|dena|lena)|dedo|dena"
    r"|(?:le|mangwa) ?(?:lunga|lungi|lenge)|lao|daalo|jod\w*|khila\w*|badal\w*|ki jagah|ke badle"
    r"|ek aur|aur ek)"
)
ADDS_HINDI = (
    r"(?:चाहिए|चाहिये|मँगवा|मंगवा|मँगा|मंगा|दे दो|दीजिए|दीजिये|ले लो|लूँगा|लूंगा|लूँगी|लूंगी|लाओ|डाल|जोड़|ऐड"
    r"|एड कर|बदल|की जगह|के बदले|एक और|भेज दो|ऑर्डर कर)"
)
WANTS = re.compile(rf"\b{ADDS}\b|{ADDS_HINDI}")
REFUSES = re.compile(
    rf"\b(?:(?:don t|dont|do not|never|no need to)(?: \S+)?|not) {ADDS}\b"
    rf"|\b{ADDS}(?: karo| karna| kar)? (?:mat|nahi|nahin)\b"
    rf"|\b(?:mat|nahi|nahin) {ADDS}\b|{ADDS_HINDI}\S*(?: \S+)? (?:मत|नहीं)|मत {ADDS_HINDI}"
)
STARTS_A_QUESTION = re.compile(
    r"(?:(?:hey|hi|hello|ok|okay|and|so|but|genie|please|aur|और) )*"
    r"(?:(?:how|when|where|why|what|which|who|whose|is|are|was|were|does|did|has|have|will)\b"
    r"|do (?:you|i|we|they|these|those|the|any)\b"
    r"|(?:kab|kahan|kidhar|kitn\w+|kais\w+|kaun\w*)\b|कब|कहाँ|कहां|कितन|कैस|कौन)"
)
POINTS = set(ORDINALS) | get_words(
    "it this that these those one ones dish same woh wo yeh ye wahi wala wali वह यह वही वाला वाली"
)
POLITE = get_words(
    "also too back now just sorry actually thanks thank you can could we genie so well great good "
    "perfect nice both them portion portions plate plates bhi abhi kya aap yaar zara mere liye "
    "mera meri cart भी अभी आप क्या ज़रा जरा मेरे लिए लिये कार्ट प्लीज़ प्लीज"
)
SUPERLATIVE = re.compile("|".join([*(rule for rule, _, _ in BEST_BY), r"\bsabse\b|सबसे"]))

CANCELS = r"(?:\bcancel\w*|\bcall(?: \S+){0,3} off\b|\bradd\b|रद्द|कैंसल|कैंसिल)"
UNWANTED = r"\bdon t want (?:the|my|this|that) order\b|\border nahi chahiye\b|ऑर्डर नहीं चाहिए"
ASKS_CANCEL = re.compile(rf"{CANCELS}|{UNWANTED}")
KEEPS_ORDER = re.compile(
    rf"\b{NEVER}(?: \S+){{0,2}} {CANCELS}|{CANCELS}(?: \S+)? {NEVER_AFTER}(?!\S)"
    rf"|(?<!\S){NEVER_AFTER} (?:\S+ )?{CANCELS}"
)
ONLY_ASKS_ABOUT_CANCELLING = re.compile(
    rf"{STARTS_A_QUESTION.pattern}|\bif (?:i|we)\b|\b(?:can|could|may) (?:i|we)\b|\bable to\b"
    r"|\bcancel\w* (?:policy|fees?|charges?|ho sak\w+)\b|रद्द हो सक|कैंसल हो सक|कैंसिल हो सक"
)

NEW_CART = re.compile(
    r"\b(?:new|fresh|naya|naye) cart\b|\bstart (?:over|afresh|a new one)\b|नया कार्ट|नए कार्ट"
    r"|\b(?:replace|clear|empty|drop|discard|remove|change) (?:\S+ ){0,2}(?:cart|it)\b"
)
KEEPS_CART = re.compile(
    rf"\b(?:keep|{NEVER})\b|\brehne\b|(?<!\S){NEVER_AFTER}(?!\S)|\bno\b|रहने|रखो|रखिए"
)
NAMES_CART = re.compile(r"\bcart\b|कार्ट")
AGREES = re.compile(
    r"(?:yes|yep|yeah|yup|ok|okay|sure|haan|han|ji|theek hai|go ahead)\b|हाँ|हां|जी|ठीक है"
)

NUMBER_WORDS = {
    1: "one single ek एक",
    2: "two couple pair both twice double dono दो दोनों",
    3: "three teen तीन",
    4: "four char chaar चार",
    5: "five paanch panch पाँच पांच",
    6: "six chhe chhah छह छः छे",
    7: "seven saat सात",
    8: "eight aath आठ",
    9: "nine nau नौ",
    10: "ten das दस",
    11: "eleven gyarah ग्यारह",
    12: "twelve dozen barah darjan बारह दर्जन",
    15: "fifteen pandrah पंद्रह",
    20: "twenty bees बीस",
}
NUMBER_WORDS = {word: number for number, words in NUMBER_WORDS.items() for word in words.split()}
# "do" is two in Hinglish, a verb in English and "give" in "de do".
HINGLISH_TWO = re.compile(
    r"\bdo (?:kar\w*|plates?|logo?n?|packets?|bowls?|portions?|aur)\b"
    r"|\b(?:ise|isko|aur|sirf|bas) do\b"
    r"|^do (?!you|i|we|they|not|it|that|this|the|u)\S"
)
NOT_A_COUNT = re.compile(
    rf"{RUPEES}\s*\d[\d,]*|\d[\d,]*\s*{RUPEES}"
    r"|\d+\s*-?\s*(?:(?:min|mins|minutes?|minat|hours?|hrs?|ghant[ae]|kms?|k?cal|calories|grams?|gm"
    r"|ml|stars?|percent|am|pm|baje)\b|%|मिनट|घंट|किमी|बजे)"
    r"|\b(?:from|at)\s+(?:[^\W\d]+\s+){1,3}\d+|\d+(?=\s+(?:se|से)(?!\S))"
    r"|\b(?:under|below|within|option|number)\s+\d+"
)
MORE = re.compile(r"\b(?:more|another|extra|additional|increase|aur|badha\w*)\b|और|बढ़ा")
LESS = re.compile(
    r"\b(?:less|fewer|remove|reduce|decrease|drop|minus|kam|ghata\w*|hata\w*|nikal\w*)\b"
    r"|कम|घटा|हटा|निकाल"
)
DOUBLE = re.compile(r"\b(?:double|twice|dugna|duguna|dogun[ae])\b|दोगुन|दुगुन")
HALF = re.compile(r"\b(?:half|halve|aadha|adha)\b|आधा")

ORDER_WORDS = get_words(
    "say yes yep yeah no to order place confirm it this that the your my a now please just reply "
    "with ok okay go ahead and shall should i we me do you want would like ready for from if "
    "haan ji boliye kahiye bol kah dijiye karne karna kare karein karen karun karoon kar doon du "
    "dun ke liye ko se kya main mein aap ise yeh hai hoon chahte chahenge place rs total "
    "हाँ हां कहिए बोलिए ऑर्डर कन्फर्म करने के लिए करें करूँ करूं क्या मैं आप इसे यह कर दूँ दूं से को है"
)
ORDERS = re.compile(r"\b(?:order|place|confirm)\b|ऑर्डर|कन्फर्म")
SAYS_YES = re.compile(r"\b(?:yes|yep|yeah|haan)\b|हाँ|हां")
CLAUSES = re.compile(r"(?<=[.!?।])\s+|[,;:\n]|\s[-–—]\s")


def is_a_question(text: str) -> bool:
    """Whether the message only wants to know something, such as "how spicy is it"."""
    return bool(STARTS_A_QUESTION.match(normalise(text)))


def agrees(text: str) -> bool:
    plain = normalise(text)
    return bool(AGREES.match(plain)) and not KEEPS_CART.search(plain)


def asks_to_add(text: str, last_reply: str, dish_id: str, names: dict[str, str]) -> bool:
    """Whether the message asks for this dish. `names` are the dishes the chat knows, by id."""
    plain = normalise(text)
    if read_reply(text) == "no" or is_a_question(text):
        return False
    if named := find_mentioned(names, text):
        is_refused = REFUSES.search(plain) and not WANTS.search(REFUSES.sub(" ", plain))
        return dish_id in named and not is_refused
    if agrees(text) and not WANTS.search(plain):
        return bool(find_mentioned({dish_id: names.get(dish_id, "")}, last_reply))
    if SUPERLATIVE.search(plain):
        return "?" not in text
    wanted = REFUSES.sub(" ", plain)
    others = {word for word in WANTS.sub(" ", wanted).split() if not word.isdecimal()}
    names_nothing_else = others <= NOT_NAMES | POINTS | POLITE
    return names_nothing_else and bool(WANTS.search(wanted) or others & POINTS)


def asks_for_new_cart(text: str, last_reply: str) -> bool:
    plain = normalise(text)
    if KEEPS_CART.search(plain):
        return False
    return bool(NEW_CART.search(plain)) or (
        agrees(text) and bool(NAMES_CART.search(normalise(last_reply)))
    )


def asks_to_cancel(text: str, last_reply: str) -> bool:
    """Only a clear request, or a yes to Genie's question about it."""
    plain, asked = normalise(text), normalise(last_reply)
    if read_reply(text) == "yes":
        return "?" in last_reply and bool(ASKS_CANCEL.search(asked))
    return bool(ASKS_CANCEL.search(plain)) and not (
        KEEPS_ORDER.search(plain) or ONLY_ASKS_ABOUT_CANCELLING.search(plain)
    )


def find_counts(text: str) -> set[int]:
    """The numbers in a message that can be a number of portions."""
    text = NOT_A_COUNT.sub(" ", text.lower())
    plain = normalise(text)
    counts = {NUMBER_WORDS[word] for word in plain.split() if word in NUMBER_WORDS}
    counts |= {int(word) for word in plain.split() if word.isdecimal()}
    return counts | ({2} if HINGLISH_TWO.search(plain) else set())


def allows_quantity(text: str, counts: set[int], current: int, wanted: int) -> bool:
    """Whether the message leads from the current quantity of a dish to the wanted one."""
    plain, steps = normalise(text), find_counts(text) or {1}
    return (
        wanted in counts
        or bool(MORE.search(plain) and wanted - current in steps)
        or bool(LESS.search(plain) and current - wanted in steps)
        or bool(DOUBLE.search(plain) and wanted == 2 * current)
        or bool(HALF.search(plain) and wanted * 2 == current)
    )


def asks_something_else(reply: str, names: list[str]) -> bool:
    """Whether a yes to this reply could mean something else than placing the previewed order."""
    known = ORDER_WORDS | get_words(" ".join(names))
    for clause in CLAUSES.split(reply):
        plain = normalise(clause)
        if "?" not in clause and not SAYS_YES.search(plain):
            continue
        words = {word for word in plain.split() if not word.isdecimal()}
        if not ORDERS.search(plain) or not words <= known:
            return True
    return False


def names_the_order(text: str) -> bool:
    """Whether a yes says itself what it is for, as "yes, place the order" does."""
    return bool(ORDERS.search(normalise(text)))
