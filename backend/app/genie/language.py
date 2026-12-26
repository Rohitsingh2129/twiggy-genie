"""Which language the user writes in, and which sentences of a reply are in another one."""

import re

from langchain_core.messages import AnyMessage, HumanMessage

from app.genie.wording import DEVANAGARI, normalise, read_reply, split_sentences

HINGLISH = set(
    "mujhe mujhko humein hume hamein mera meri mere hamara hamare aap aapka aapki aapke aapko "
    "tumhe tumhara kuch kucch kuchh kya kyun kyon kaise kahan kitna kitne kitni hain hoon raha "
    "rahi rahe nahi nahin chahiye chaiye chahie chahenge karo kardo karna karke kariye karein "
    "dedo dijiye dena batao bataiye dikhao dikhaiye mangwao mangwana mangao khilao khilaiye "
    "khilado hatao hatado badhao bhejo chalega chalegi ka ki ke ko mein andar aur bhi ek wala "
    "wali wale yeh woh wahi isse usse iska uska isme usme haan sabse abhi aaj lekin agar bhook "
    "bhookh bhukh lagi lijiye dekhiye dekho yahan yahaan liye theek gaya gayi gaye diya hua hui "
    "sakte sakta sakti boliye pasand maine humne sirf waise tak rupaye rupay milega milegi "
    "lagbhag".split()
)
# Also dish or restaurant names, English words or typos, so they don't outweigh English around them.
WEAK_HINGLISH = set(
    "hai hum tum khana khaana khane khaane accha acha achha acchi achi jaldi teekha teekhi tikha "
    "meetha meethi mitha sasta saste sasti halka namkeen nashta mat koi lao bahut bohot thoda "
    "zyada yaar bhai kam pehla pehli doosra doosri dusra dusri aakhri badhiya apna apni apne "
    "namaste".split()
)
HINGLISH_PHRASE = re.compile(
    r"\b(?:de|kar|hata|bana|la|le|dila|bhej|rakh|khila|badha|dikha|bata|mangwa) (?:do|dena|lo)\b"
)
NAMES = re.compile(r"\b(?:chow|lo) mein\b|\bdahi ke (?:kebab|kabab)s?\b|\bmeetha paan\b")
ENGLISH = set(
    "a an the i im my you your we our it its are was this that these those something anything "
    "some any what which who how when where can could would should will want need like have has "
    "get give show find with without and but of from for on at than not here there".split()
)
NEUTRAL = set(
    "yes yep yeah yup no nope nah ok okay k hm hmm rs do veg chicken mutton egg paneer dal daal "
    "makhani aloo gobi paratha roti naan kulcha dosa idli sambar vada medu upma rava uttapam "
    "biryani pulao thali khichdi chaat bhel pani puri dabeli pav bhaji samosa kachori chole "
    "bhature rajma tikka masala kadai karahi korma kofta palak rogan josh gosht kebab kabab "
    "tandoori hakka manchurian schezwan momo momos pizza burger gulab jamun rasmalai kulfi "
    "jalebi halwa kheer lassi chai raita mysore hyderabadi chettinad jeera dum kathi chikki".split()
)
APP_MESSAGE = "preview my order"  # sent by a button of the app, in every language


def find_language(text: str) -> str | None:
    """None when the message has no language of its own, such as "yes", "2" or "Dal Makhani"."""
    plain = NAMES.sub(" ", normalise(text))
    words = set(plain.split())
    if DEVANAGARI.search(plain):
        return "hindi"
    if words & HINGLISH or HINGLISH_PHRASE.search(plain):
        return "hinglish"
    if words & WEAK_HINGLISH and not words & ENGLISH:
        return "hinglish"
    is_neutral = all(word in NEUTRAL or word.isdecimal() for word in words)
    return None if is_neutral or plain == APP_MESSAGE or read_reply(plain) else "english"


def get_language(messages: list[AnyMessage]) -> str:
    """The language of the user's latest message that has one."""
    for message in reversed(messages):
        if isinstance(message, HumanMessage) and (language := find_language(message.text)):
            return language
    return "english"


def is_readable(text: str, language: str) -> bool:
    """Whether someone who writes in this language can read the text.

    English is fine for everyone, because replacing it would lose what it says.
    """
    plain = NAMES.sub(" ", normalise(text))
    if language == "hindi":
        return True
    if DEVANAGARI.search(plain):
        return False
    if language == "hinglish":
        return True
    words = set(plain.split())
    count = len(words & (HINGLISH | WEAK_HINGLISH)) + bool(HINGLISH_PHRASE.search(plain))
    return count == 0 or (count == 1 and bool(words & ENGLISH))


def keep_readable(text: str, language: str) -> str:
    """Leaves out the sentences in another language, and everything if no real sentence is left."""
    sentences = split_sentences(text)
    kept = [it for it in sentences if is_readable(it, language)]
    if len(kept) == len(sentences):
        return text
    kept = " ".join(kept).strip()
    is_sentence = language != "english" or set(normalise(kept).split()) & ENGLISH
    return kept if is_sentence else ""
