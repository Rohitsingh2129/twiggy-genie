"""Recognises a food request that says nothing about the food, such as "I'm hungry"."""

import re

from app.genie.choice import get_words, is_delegating
from app.genie.wording import normalise

WISHES = get_words(
    "something anything hungry starving famished munchies kuch kucch kuchh bhook bhookh bhukh "
    "bhuk bhookha bhookhi bhooka bhooki bhukha bhukhi कुछ भूख भूखा भूखी भूखे"
)
# These can also be about the options or the preview on the screen.
FOOD = get_words(
    "food feed eat meal dish dishes suggest suggestion suggestions recommend recommendation "
    "recommendations khana khaana khane khaane khaun khaoon khau khilao khilaao khila khilado "
    "khilaiye खाना खाने खाऊँ खाऊं खिलाओ खिला खिलाइए खिलाइये खिलाएं सुझाओ सुझाव सुझाइए"
)
FILLERS = get_words(
    "a an some any i m im am we re you d ll ve s let us me to for of what can could should do "
    "would will want wanna need like love feel feeling craving crave fancy have having get give "
    "gimme bring find show tell help order try eating so very really super quite just now today "
    "right please pls plz kindly hey hi hello genie nice good great tasty yummy delicious "
    "amazing awesome lovely decent fantastic interesting special mujhe mujhko hume humein hamein "
    "hum main mai mein bahut bohot bahot zor lag lagi rahi raha hai hain hoon hun ho ka ke ki ko "
    "sa si koi kya bhi toh na mann man dil chahiye chaiye chahie dedo de dijiye dena lao la le "
    "aao batao bata bataiye dikhao dikha dikhaiye karo karna kar karun karu mangwao mangwa "
    "mangwana mangao manga bhejo accha acha achha achcha acchi achi badhiya mast mazedar "
    "mazedaar swadisht zabardast lajawab aaj abhi yaar bhai ji zara namaste h मुझे मुझको हमें हम "
    "मैं बहुत ज़ोर जोर लग लगी रही रहा है हैं हूँ हूं का के की को सा सी कोई क्या भी तो ना मन दिल "
    "चाहिए चाहिये दो दे दीजिए दीजिये दें लाओ ला ले बताओ बता बताइए बताइये दिखाओ दिखा दिखाइए ऑर्डर "
    "करो करना कर करें करूँ मँगवाओ मंगवाओ मँगाओ मंगाओ मँगा मंगा भेजो अच्छा अच्छी अच्छे बढ़िया "
    "मज़ेदार मजेदार स्वादिष्ट टेस्टी लज़ीज़ आज अभी यार भाई जी ज़रा जरा प्लीज़ प्लीज कृपया नमस्ते "
    "जीनी"
)
KNOWN = WISHES | FOOD | FILLERS
OPEN_PHRASES = re.compile(
    r"\bin the mood\b|\bwhat (?:should|shall|can) (?:i|we) (?:order|get|have|try)\b"
    r"|\b(?:not sure|no idea|don t know|dont know|do not know) what "
    r"(?:to|i want to|we want to) (?:order|get|have|try|eat)\b|\bwhat ?s good\b"
)
STRONG_HUNGER = re.compile(r"(?:tez|तेज़|तेज) (?=bh|भूख)")
HANDS_OVER = re.compile(r"\banything you (?:like|want|suggest|recommend)\b")

QUESTIONS = {
    "english": {
        "question": "What are you in the mood for?",
        "options": ["Something spicy", "Something light", "Something sweet", "Surprise me"],
    },
    "hinglish": {
        "question": "Aapka kya khane ka mann hai?",
        "options": ["Kuch teekha", "Kuch halka", "Kuch meetha", "Aap hi chuno"],
    },
    "hindi": {
        "question": "आपका क्या खाने का मन है?",
        "options": ["कुछ तीखा", "कुछ हल्का", "कुछ मीठा", "आप ही चुनिए"],
    },
}


def is_vague(text: str, has_context: bool = False) -> bool:
    """Whether every word is a known one that names no wish.

    An unknown word may be a dish, a place or anything else concrete, so it is left to the LLM.
    `has_context` says that options or a preview are on the screen.
    """
    plain = STRONG_HUNGER.sub("", re.sub(r"(\w)\1{2,}", r"\1", normalise(text)))
    if is_delegating(plain) or HANDS_OVER.search(plain):
        return False
    words = get_words(OPEN_PHRASES.sub("food", plain))
    return words <= KNOWN and bool(words & (WISHES if has_context else WISHES | FOOD))


def is_vague_question(text: str) -> bool:
    return any(text == it["question"] for it in QUESTIONS.values())
