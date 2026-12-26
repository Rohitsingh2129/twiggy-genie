import re
import unicodedata

from langchain_core.messages import AnyMessage, HumanMessage

YES = r"(?:yes|yep|yeah|yup|haan ?ji|ji haan|haan|han|haa|ha|हाँ जी|हां जी|जी हाँ|जी हां|हाँ|हां)"
ACTION = (
    r"(?:confirm(?:ed)?(?: it| order| the order)?|(?:order|place) (?:it|the order|my order)"
    r"|place order|go ahead|order kar ?do|order karo|confirm kar ?do|कन्फर्म|ऑर्डर कर दो)"
)
PLAIN_YES = re.compile(
    rf"(?:{YES}(?: {YES})?(?: please)?(?: {ACTION})?|(?:(?:ok|okay) )?{ACTION})(?: please)?"
)
PLAIN_NO = re.compile(
    r"(?:no|nope|nah|nahi|nahin|नहीं|नही)(?: (?:thanks|thank you|please|chahiye|चाहिए))?"
)

ALLERGY = r"(?:allerg\w*|intoleran\w*|एलर्जी)"
NOT_ALLERGIC = re.compile(
    rf"\b(?:not|no|never|any|without)\s+(?:\w+\s+)?{ALLERGY}|{ALLERGY}\s+(?:nahi|nahin|नहीं)"
)
ALLERGEN_WORDS = {
    "dairy": "dairy milk lactose cheese paneer butter ghee curd dahi doodh cream दूध",
    "gluten": "gluten wheat maida gehu",
    "soy": "soy soya tofu",
    "peanut": "peanut peanuts groundnut groundnuts moongfali mungfali nut nuts मूंगफली",
    "tree_nut": "cashew cashews kaju almond almonds badam walnut walnuts akhrot pista "
    "pistachio pistachios nut nuts काजू बादाम",
    "egg": "egg eggs anda ande अंडा अंडे",
    "shellfish": "shellfish prawn prawns shrimp shrimps crab crabs lobster lobsters jhinga",
}

HINGLISH = set(
    "mujhe chahiye kuch karo kardo hai nahi nahin ke ka ki mein andar aur wala wali khana "
    "khane accha acha jaldi teekha tikha sasta batao dikhao mangwao haan kya koi bhi mat".split()
)

CLAIMS = re.compile(
    r"\border\b[^.!?]*\b(?:placed|confirmed)\b|\bplaced (?:your|the) order\b"
    r"|\border\b[^.!?]*\b(?:ho gaya|ho gya|kar diya)\b|ऑर्डर[^।.!?]*(?:हो गया|कर दिया)"
)
NOT_A_CLAIM = re.compile(
    r"\b(?:not|no|nothing|until|once|after|before|when|if|only|will|unless|to be|can|nahi|nahin"
    r"|baad|jab)\b|n't|नहीं|बाद"
)

TEXTS = {
    "english": {
        "placed": "Done. {restaurant} has your order, and it should reach you in about "
        "{eta} minutes.",
        "ask_again": "{question}",
        "closed": "Okay, nothing was ordered. Your cart is still here.",
        "no_preview": "There's no order waiting for a yes. Ask me to preview your cart first.",
        "already_placed": "That order was already placed, so I didn't order again.",
        "previewed": "{items} from {restaurant} comes to ₹{total}, in about {eta} minutes.",
        "over_budget": " That's over your budget.",
        "alternative": " {name} instead of {replaces} would make it ₹{total}.",
        "say_yes": " Say yes to order.",
        "nothing_placed": "Nothing has been ordered yet. An order is placed only after you see "
        "its preview and say yes.",
    },
    "hinglish": {
        "placed": "Ho gaya. {restaurant} ko aapka order mil gaya hai, lagbhag {eta} minute mein "
        "pahunch jayega.",
        "ask_again": "Is order ke liye ek aur haan chahiye ({reasons}). Total ₹{total} hai. "
        "Confirm karein?",
        "closed": "Theek hai, kuch order nahi hua. Aapka cart waise hi hai.",
        "no_preview": "Abhi koi order haan ka wait nahi kar raha. Pehle mujhse cart ka preview "
        "maangiye.",
        "already_placed": "Woh order pehle hi place ho chuka hai, maine dobara order nahi kiya.",
        "previewed": "{restaurant} se {items}, total ₹{total}, lagbhag {eta} minute mein.",
        "over_budget": " Yeh aapke budget se zyada hai.",
        "alternative": " {replaces} ki jagah {name} lene par total ₹{total} hoga.",
        "say_yes": " Order karne ke liye haan boliye.",
        "nothing_placed": "Abhi kuch order nahi hua hai. Preview dekhkar aapke haan kehne ke baad "
        "hi order hota hai.",
    },
    "hindi": {
        "placed": "हो गया। {restaurant} को आपका ऑर्डर मिल गया है, लगभग {eta} मिनट में पहुँच जाएगा।",
        "ask_again": "इस ऑर्डर के लिए एक और हाँ चाहिए ({reasons})। कुल ₹{total} है। कन्फर्म करें?",
        "closed": "ठीक है, कुछ ऑर्डर नहीं हुआ। आपका कार्ट वैसा ही है।",
        "no_preview": "अभी कोई ऑर्डर हाँ का इंतज़ार नहीं कर रहा। पहले मुझसे कार्ट का प्रीव्यू माँगिए।",
        "already_placed": "वह ऑर्डर पहले ही हो चुका है, मैंने दोबारा ऑर्डर नहीं किया।",
        "previewed": "{restaurant} से {items}, कुल ₹{total}, लगभग {eta} मिनट में।",
        "over_budget": " यह आपके बजट से ज़्यादा है।",
        "alternative": " {replaces} की जगह {name} लेने पर कुल ₹{total} होगा।",
        "say_yes": " ऑर्डर करने के लिए हाँ कहिए।",
        "nothing_placed": "अभी कुछ ऑर्डर नहीं हुआ है। प्रीव्यू देखकर आपके हाँ कहने के बाद ही ऑर्डर होता है।",
    },
}
REASONS = {
    "english": {"large_order": "above ₹2,000", "over_budget": "over your budget"},
    "hinglish": {"large_order": "₹2,000 se zyada", "over_budget": "budget se zyada"},
    "hindi": {"large_order": "₹2,000 से ज़्यादा", "over_budget": "बजट से ज़्यादा"},
}


def normalise(text: str) -> str:
    text = unicodedata.normalize("NFC", text).lower()
    return " ".join(re.sub(r"[^\w\s\u0900-\u0963]", " ", text).split())


def read_reply(text: str) -> str | None:
    plain = normalise(text)
    if PLAIN_YES.fullmatch(plain):
        return "yes"
    return "no" if PLAIN_NO.fullmatch(plain) else None


def find_allergens(text: str) -> list[str]:
    lowered = unicodedata.normalize("NFC", text).lower()
    if not re.search(ALLERGY, lowered) or NOT_ALLERGIC.search(lowered):
        return []
    words = set(normalise(text).split())
    return [name for name, known in ALLERGEN_WORDS.items() if words & set(known.split())]


def get_language(messages: list[AnyMessage]) -> str:
    for message in reversed(messages):
        if not isinstance(message, HumanMessage):
            continue
        plain = normalise(message.text)
        if re.search(r"[\u0900-\u097f]", plain):
            return "hindi"
        if HINGLISH & set(plain.split()):
            return "hinglish"
        if read_reply(plain) is None:
            return "english"
    return "english"


def needs_an_answer(text: str) -> bool:
    """Whether the message asks or says something that a preview alone doesn't answer."""
    return "?" in text or bool(re.search(ALLERGY, text.lower()))


def describe_preview(preview: dict, language: str) -> str:
    texts = TEXTS[language]
    items = ", ".join(f"{item['quantity']} × {item['name']}" for item in preview["items"])
    answer = texts["previewed"].format(
        items=items,
        restaurant=preview["restaurant_name"],
        total=f"{preview['total']:,}",
        eta=preview["eta_minutes"],
    )
    if "over_budget" in preview["extra_reasons"]:
        answer += texts["over_budget"]
        for swap in preview["alternatives"][:1]:
            answer += texts["alternative"].format(
                name=swap["name"],
                replaces=swap["replaces"]["name"],
                total=f"{swap['new_total']:,}",
            )
    return answer + texts["say_yes"]


def claims_an_order(text: str) -> bool:
    sentences = re.split(r"(?<=[.!?।])\s+|\n", text.lower().replace("’", "'"))
    return any(CLAIMS.search(it) and not NOT_A_CLAIM.search(it) for it in sentences)


def remove_markdown(text: str) -> str:
    text = re.sub(r"\*\*|__|`", "", text)
    return re.sub(r"(?m)^\s*(?:#+|[*-])\s+", "", text).strip()
