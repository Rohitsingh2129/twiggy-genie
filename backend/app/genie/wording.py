import re
import unicodedata

DEVANAGARI = re.compile(r"[\u0900-\u097f]")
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

PLAIN_PREVIEW = re.compile(
    r"(?:(?:show|see) )?(?:me )?(?:the |a |my )?preview(?: (?:the|my))?(?: (?:order|cart))?"
    r"(?: please)?|(?:order|cart) ka preview(?: (?:dikhao|dikha do))?|प्रीव्यू(?: दिखाओ)?"
)

ALLERGY = r"(?:allerg\w*|intoleran\w*|एलर्जी)"
NOT_ALLERGIC = re.compile(
    rf"\b(?:not|no|never|any|without)\s+(?:\w+\s+)?{ALLERGY}|{ALLERGY}\s+(?:nahi|nahin|नहीं)"
)
ALLERGEN_WORDS = {
    "dairy": "dairy milk lactose cheese paneer butter ghee curd dahi doodh cream दूध डेयरी",
    "gluten": "gluten wheat maida gehu ग्लूटेन गेहूं",
    "soy": "soy soya tofu सोया",
    "peanut": "peanut peanuts groundnut groundnuts moongfali mungfali nut nuts मूंगफली",
    "tree_nut": "cashew cashews kaju almond almonds badam walnut walnuts akhrot pista "
    "pistachio pistachios nut nuts काजू बादाम",
    "egg": "egg eggs anda ande अंडा अंडे",
    "shellfish": "shellfish prawn prawns shrimp shrimps crab crabs lobster lobsters jhinga",
}

CLAIMS = re.compile(
    r"\border\b[^.!?]*\b(?:placed|confirmed)\b|\bplaced (?:your|the) order\b"
    r"|\border\b[^.!?]*\b(?:ho gaya|ho gya|kar diya)\b|ऑर्डर[^।.!?]*(?:हो गया|कर दिया)"
)
NOT_A_CLAIM = re.compile(
    r"\b(?:not|no|nothing|until|once|after|before|when|if|only|will|unless|to be|can|nahi|nahin"
    r"|baad|jab)\b|n't|नहीं|बाद"
)
CLAIMS_SAVED = re.compile(
    r"\b(?:saved|stored)\b[^.!?]*\ballerg|\b(?:saved|stored|added|updated)\b[^.!?]*"
    r"\b(?:to|in|on) your (?:profile|allerg)|\bupdated your (?:profile|allerg)"
    r"|\b(?:allerg|profile)\w*[^.!?]*\b(?:(?:is|are|been) (?:now )?(?:saved|stored|updated)"
    r"|(?:save|add|update) (?:kar|ho) (?:di|li|ga))|(?:एलर्जी|प्रोफ़ाइल|प्रोफाइल)[^।.!?]*(?:सेव|जोड़)"
)
SAVED_BEFORE = re.compile(r"\b(?:your|the) (?:saved|stored)\b")

TEXTS = {
    "english": {
        "placed": "Done. {restaurant} has your order, and it should reach you in about "
        "{eta} minutes.",
        "ask_again": "{question}",
        "closed": "Okay, nothing was ordered. Your cart is still here.",
        "no_preview": "There's no order waiting for a yes. Ask me to preview your cart first.",
        "which_yes": "Is that yes for the order from {restaurant}, ₹{total}? Say yes again to "
        "place it, or tell me what else you'd like.",
        "already_placed": "That order was already placed, so I didn't order again.",
        "previewed": "{items} from {restaurant} comes to ₹{total}, in about {eta} minutes.",
        "chat_only": "I'll avoid it in this chat. Tap the button to save it to your profile.",
        "my_pick": " I picked it because: {reason}.",
        "over_budget": " That's over your budget.",
        "alternative": " {name} instead of {replaces} would make it ₹{total}.",
        "say_yes": " Say yes to order.",
        "nothing_placed": "Nothing has been ordered yet. An order is placed only after you see "
        "its preview and say yes.",
        "no_answer": "Sorry, I couldn't finish that. Could you say it in other words?",
        "options": "Here are some options to choose from.",
        "closest": "Nothing fits your limit. This is the closest option.",
        "cart_changed": "Your cart is updated.",
        "order_status": "Here is your order.",
        "what_else": "What else would you like?",
        "which_one": "Which one would you like?",
        "new_cart": "Shall I start a new cart?",
        "new_cart_options": ["Start a new cart", "Keep my cart"],
        "known_allergens": "Twiggy can only check for dairy, gluten, soy, peanut, tree nut, egg "
        "and shellfish.",
    },
    "hinglish": {
        "placed": "Ho gaya. {restaurant} ko aapka order mil gaya hai, lagbhag {eta} minute mein "
        "pahunch jayega.",
        "ask_again": "Is order ke liye ek aur haan chahiye ({reasons}). Total ₹{total} hai. "
        "Confirm karein?",
        "closed": "Theek hai, kuch order nahi hua. Aapka cart waise hi hai.",
        "no_preview": "Abhi koi order haan ka wait nahi kar raha. Pehle mujhse cart ka preview "
        "maangiye.",
        "which_yes": "Kya yeh haan {restaurant} ke ₹{total} wale order ke liye hai? Order karne ke "
        "liye phir se haan boliye, ya bataiye aur kya chahiye.",
        "already_placed": "Woh order pehle hi place ho chuka hai, maine dobara order nahi kiya.",
        "previewed": "{restaurant} se {items}, total ₹{total}, lagbhag {eta} minute mein.",
        "chat_only": "Is chat mein main ise avoid karunga. Profile mein save karne ke liye button "
        "dabaiye.",
        "my_pick": " Isliye chuna: {reason}.",
        "over_budget": " Yeh aapke budget se zyada hai.",
        "alternative": " {replaces} ki jagah {name} lene par total ₹{total} hoga.",
        "say_yes": " Order karne ke liye haan boliye.",
        "nothing_placed": "Abhi kuch order nahi hua hai. Preview dekhkar aapke haan kehne ke baad "
        "hi order hota hai.",
        "no_answer": "Maaf kijiye, yeh poora nahi ho paya. Kya aap ise doosre shabdon mein "
        "keh sakte hain?",
        "options": "Yeh kuch options hain, ek chun lijiye.",
        "closest": "Aapki limit mein kuch nahi mila. Yeh sabse kareeb hai.",
        "cart_changed": "Aapka cart update ho gaya hai.",
        "order_status": "Yeh raha aapka order.",
        "what_else": "Aur kya chahiye?",
        "which_one": "Aapko kaun sa chahiye?",
        "new_cart": "Kya main naya cart shuru karoon?",
        "new_cart_options": ["Naya cart shuru karo", "Mera cart rehne do"],
        "known_allergens": "Twiggy sirf dairy, gluten, soy, peanut, tree nut, egg aur shellfish "
        "check kar sakta hai.",
    },
    "hindi": {
        "placed": "हो गया। {restaurant} को आपका ऑर्डर मिल गया है, लगभग {eta} मिनट में पहुँच जाएगा।",
        "ask_again": "इस ऑर्डर के लिए एक और हाँ चाहिए ({reasons})। कुल ₹{total} है। कन्फर्म करें?",
        "closed": "ठीक है, कुछ ऑर्डर नहीं हुआ। आपका कार्ट वैसा ही है।",
        "no_preview": "अभी कोई ऑर्डर हाँ का इंतज़ार नहीं कर रहा। पहले मुझसे कार्ट का प्रीव्यू माँगिए।",
        "which_yes": "क्या यह हाँ {restaurant} के ₹{total} वाले ऑर्डर के लिए है? ऑर्डर करने के लिए फिर से "
        "हाँ कहिए, या बताइए और क्या चाहिए।",
        "already_placed": "वह ऑर्डर पहले ही हो चुका है, मैंने दोबारा ऑर्डर नहीं किया।",
        "previewed": "{restaurant} से {items}, कुल ₹{total}, लगभग {eta} मिनट में।",
        "chat_only": "इस चैट में इससे बचा जाएगा। प्रोफ़ाइल में सेव करने के लिए बटन दबाइए।",
        "my_pick": " इसलिए चुना: {reason}।",
        "over_budget": " यह आपके बजट से ज़्यादा है।",
        "alternative": " {replaces} की जगह {name} लेने पर कुल ₹{total} होगा।",
        "say_yes": " ऑर्डर करने के लिए हाँ कहिए।",
        "nothing_placed": "अभी कुछ ऑर्डर नहीं हुआ है। प्रीव्यू देखकर आपके हाँ कहने के बाद ही ऑर्डर होता है।",
        "no_answer": "माफ़ कीजिए, यह पूरा नहीं हो पाया। क्या आप इसे दूसरे शब्दों में कह सकते हैं?",
        "options": "ये कुछ विकल्प हैं, एक चुन लीजिए।",
        "closest": "आपकी लिमिट में कुछ नहीं मिला। यह सबसे करीब है।",
        "cart_changed": "आपका कार्ट अपडेट हो गया है।",
        "order_status": "यह रहा आपका ऑर्डर।",
        "what_else": "और क्या चाहिए?",
        "which_one": "आपको कौन सा चाहिए?",
        "new_cart": "क्या मैं नया कार्ट शुरू करूँ?",
        "new_cart_options": ["नया कार्ट शुरू करो", "मेरा कार्ट रहने दो"],
        "known_allergens": "ट्विगी सिर्फ़ डेयरी, ग्लूटेन, सोया, मूंगफली, ट्री नट, अंडा और शेलफ़िश जाँच सकता है।",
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


def add_reason(text: str, reason: str, language: str, is_whole_answer: bool) -> str:
    """Makes sure the user hears why nothing was found, whatever the LLM wrote."""
    if reason in text:
        return text
    if language == "english":
        return f"{reason} What else would you like?" if is_whole_answer else f"{reason} {text}"
    counts = re.findall(r"\d+", reason)
    return text if all(count in text for count in counts) else f"{reason} {text}"


def asks_for_preview(text: str) -> bool:
    return bool(PLAIN_PREVIEW.fullmatch(normalise(text)))


def mentions_allergy(text: str) -> bool:
    lowered = unicodedata.normalize("NFC", text).lower()
    return bool(re.search(ALLERGY, lowered)) and not NOT_ALLERGIC.search(lowered)


def find_allergens(text: str) -> list[str]:
    if not mentions_allergy(text):
        return []
    words = set(normalise(text).split())
    return [name for name, known in ALLERGEN_WORDS.items() if words & set(known.split())]


def needs_an_answer(text: str) -> bool:
    """Whether the message asks or says something that a preview alone doesn't answer."""
    return "?" in text or bool(re.search(ALLERGY, text.lower()))


def describe_preview(preview: dict, language: str, reason: str | None = None) -> str:
    texts = TEXTS[language]
    items = ", ".join(f"{item['quantity']} × {item['name']}" for item in preview["items"])
    answer = texts["previewed"].format(
        items=items,
        restaurant=preview["restaurant_name"],
        total=f"{preview['total']:,}",
        eta=preview["eta_minutes"],
    )
    if reason:
        answer += texts["my_pick"].format(reason=reason)
    if "over_budget" in preview["extra_reasons"]:
        answer += texts["over_budget"]
        for swap in preview["alternatives"][:1]:
            answer += texts["alternative"].format(
                name=swap["name"],
                replaces=swap["replaces"]["name"],
                total=f"{swap['new_total']:,}",
            )
    return answer + texts["say_yes"]


def split_sentences(text: str) -> list[str]:
    return re.split(r"(?<=[.!?।])\s+|\n", text.replace("’", "'"))


def claims_an_order(text: str) -> bool:
    sentences = split_sentences(text.lower())
    return any(CLAIMS.search(it) and not NOT_A_CLAIM.search(it) for it in sentences)


def correct_saved_allergy(text: str, language: str) -> str:
    """Only the user's tap saves an allergy, so a sentence that says it was saved is replaced."""

    def is_claim(sentence: str) -> bool:
        plain = sentence.lower()
        return bool(CLAIMS_SAVED.search(plain)) and not (
            NOT_A_CLAIM.search(plain) or SAVED_BEFORE.search(plain)
        )

    sentences = split_sentences(text)
    if not any(map(is_claim, sentences)):
        return text
    fixed = [TEXTS[language]["chat_only"] if is_claim(it) else it for it in sentences]
    return " ".join(dict.fromkeys(fixed))


def remove_markdown(text: str) -> str:
    text = re.sub(r"\*\*|__|`", "", text)
    return re.sub(r"(?m)^\s*(?:#+|[*-])\s+", "", text).strip()
