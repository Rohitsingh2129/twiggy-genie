"""Reads a price limit from the user's own words, in English, Hinglish and Hindi."""

import re
import unicodedata
from collections.abc import Iterator

RUPEES = r"(?:₹|\brs\b\.?|\binr\b|\brupees?\b|\brupay\w*|\brupaiye\b|रुपये|रुपए|रुपयों|रु\.?)"
AMOUNT = re.compile(
    rf"(?P<sign>{RUPEES}\s*)?(?<![\d.,])(?P<digits>\d[\d,]*(?:\.\d+)?)"
    rf"(?P<thousands>\s*(?:k\b|hazaa?r\b|हज़ार|हजार))?(?:/-|(?P<unit>\s*{RUPEES}))?"
)
OTHER_UNIT = re.compile(
    r"[\s-]*(?:(?:min|mins|minutes?|minat|hours?|hrs?|ghant[ae]|kms?|k?cal|calories|grams?|gm?|ml"
    r"|people|persons?|log|logon|stars?|items?|dish(?:es)?|plates?|pieces?|am|pm|baje|%)\b"
    r"|मिनट|घंट|किमी|लोग|बजे|प्लेट)"
)
MONEY_WORD = r"(?:\b(?:budget|limit)\b|बजट|लिमिट)"
BEFORE = re.compile(
    r"(?:\b(?:under|below|within|less than|lower than|cheaper than|up ?to|at most|max(?:imum)?"
    r"|not (?:more|over|above)(?: than)?|no more than)(?: of| is| about)?"
    r"|\b(?:increase|raise|extend|stretch|go)(?: \w+){0,3} to"
    r"|\bbetween \D{0,10}\d[\d,]*\D{0,10} (?:and|to|-))\s*$"
)
AFTER_MONEY_WORD = re.compile(
    rf"{MONEY_WORD}(?: for \d+)?[^\d.!?।]{{0,25}}(?:\d[\d,]*\s*(?:to|se|-|से)\s*)?$"
)
OLD_LIMIT = re.compile(
    r"\b(?:remove|forget|ignore|drop|cancel|clear|without|no)\s+(?:\w+\s+){0,2}"
    rf"(?:{RUPEES}\s*)?\d[\d,]*\s*(?:{RUPEES}\s*)?{MONEY_WORD}"
)
MORE_BEFORE = re.compile(r"\b(?:increase|raise|extend|stretch)\b[^\d.!?]{0,25}\bby\s*$")
LESS_BEFORE = re.compile(r"\b(?:decrease|reduce|lower|cut)\b[^\d.!?]{0,25}\bby\s*$")
MORE_AFTER = re.compile(r"\s*(?:(?:se|aur|more)\s+)?(?:badha|barha)|\s*(?:से |और )?बढ़ा")
LESS_AFTER = re.compile(r"\s*(?:(?:se|aur)\s+)?(?:ghata|kam kar)|\s*(?:से |और )?(?:घटा|कम कर)")
AFTER = re.compile(
    r"\s*(?:(?:ke|k) (?:andar|under|neeche|niche|bheetar|beech)\b"
    r"|se (?:kam|neeche|niche|sasta|zyada na\w*)\b(?! na)|tak\b|(?:or|and) (?:less|below|under)\b"
    r"|(?:ka |ki )?(?:budget|limit|max(?:imum)?|tops)\b|(?:mein|me)\b"
    r"|(?:is |s )?(?:fine|ok|okay|chaleg[ai])\b"
    r"|के (?:अंदर|अन्दर|भीतर|नीचे|बीच)|से (?:कम|नीचे|सस्ता)(?! नहीं)|तक|में|(?:का )?(?:बजट|लिमिट))"
)
LOWEST = re.compile(r"\b(?<!not )(?:over|above|more than|at least|kam se kam)\s*$|कम से कम\s*$")
NO_LIMIT = re.compile(
    r"\b(?:no|without|remove|forget|ignore|drop|cancel|clear)(?: \w+){0,2} (?:budget|limit)\b"
    r"|\bany price\b|\bprice (?:doesn'?t|does not|no longer) matters?\b"
    r"|\bmoney is(?: no|n'?t| not)(?: an?)? (?:issue|object|problem)\b"
    r"|\b(?:budget|limit) (?:hata|bhool|nahi|nahin|ki (?:chinta|tension|fikar) (?:nahi|mat))\w*"
    r"|\bkoi (?:budget|limit) (?:nahi|nahin)\b|\bkitne ka bhi\b"
    r"|कोई (?:बजट|लिमिट) नहीं|(?:बजट|लिमिट) (?:हटा|भूल|नहीं)|कितने का भी"
)
SMALLEST_BARE_LIMIT = 50  # below this, a number without rupees or budget is rarely a price
LARGEST_LIMIT = 1_000_000


def simplify(text: str) -> str:
    """Leaves out the amount of a limit that the user takes back."""
    plain = unicodedata.normalize("NFC", text).lower().replace("’", "'")
    return OLD_LIMIT.sub("no limit", plain)


def find_amounts(text: str) -> Iterator[tuple[re.Match, float]]:
    for found in AMOUNT.finditer(text):
        yield found, float(found["digits"].replace(",", "")) * (1000 if found["thousands"] else 1)


def find_limit(text: str) -> int | None:
    """The last price limit in the message."""
    text, limit = simplify(text), None
    for found, amount in find_amounts(text):
        before, after = text[: found.start()], text[found.end() :]
        is_money = bool(found["sign"] or found["unit"])
        is_limit = AFTER_MONEY_WORD.search(before) or BEFORE.search(before) or AFTER.match(after)
        smallest = 1 if is_money else SMALLEST_BARE_LIMIT
        if (
            is_limit
            and not LOWEST.search(before)
            and not get_change(before, after)
            and smallest <= amount <= LARGEST_LIMIT
            and (is_money or not OTHER_UNIT.match(after))
        ):
            limit = int(amount)
    return limit


def get_change(before: str, after: str) -> int:
    """1 when the amount is added to the limit, -1 when it is taken off, and otherwise 0."""
    if MORE_BEFORE.search(before) or MORE_AFTER.match(after):
        return 1
    return -1 if LESS_BEFORE.search(before) or LESS_AFTER.match(after) else 0


def change_limit(text: str, current: int | None) -> int | None:
    """The new limit when the user moves the current one by an amount, or None."""
    text = simplify(text)
    if current is None or not re.search(MONEY_WORD, text):
        return None
    for found, amount in find_amounts(text):
        if change := get_change(text[: found.start()], text[found.end() :]):
            return max(1, min(LARGEST_LIMIT, current + change * int(amount)))
    return None


def removes_limit(text: str) -> bool:
    return find_limit(text) is None and bool(NO_LIMIT.search(simplify(text)))
