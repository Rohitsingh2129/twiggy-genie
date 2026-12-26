"""Keeps a reply in the user's language, without asking the LLM again."""

from app.genie.choice import VERSIONS
from app.genie.language import is_readable, keep_readable
from app.genie.memory import Memory, is_preview_waiting
from app.genie.rules import get_offer
from app.genie.state import Turn
from app.genie.vague import QUESTIONS
from app.genie.wording import (
    ALLERGEN_WORDS,
    TEXTS,
    describe_preview,
    mentions_allergy,
    normalise,
    split_sentences,
)

INGREDIENTS = {"paneer", "butter", "cheese", "cream", "curd", "dahi", "ghee", "tofu"}


def list_facts(turn: Turn, memory: Memory, language: str) -> list[str]:
    """What the user must hear, even when the LLM's own words are dropped."""
    facts = [refusal["refused"] for refusal in turn.refusals]
    if turn.nothing_found:
        facts.append(turn.nothing_found)
    has_noted = any(call["name"] == "remember_allergies" for call in turn.record.tool_calls)
    if has_noted or mentions_allergy(turn.text):
        if set(memory["allergens"]) - set(turn.profile.allergens):
            facts.append(TEXTS[language]["chat_only"])
        facts.append(TEXTS[language]["known_allergens"])
    return list(dict.fromkeys(facts))


def name_allergens(text: str, dishes: list[str]) -> set[str]:
    """The allergens a text speaks of, apart from those in dish names such as Egg Biryani."""
    plain = f" {normalise(text)} "
    for dish in dishes:
        name = " ".join(it for it in normalise(dish).split() if it not in VERSIONS)
        plain = plain.replace(f" {name} ", " ")
    words = set(plain.split()) - INGREDIENTS
    return {name for name, known in ALLERGEN_WORDS.items() if words & set(known.split())}


def find_warnings(turn: Turn, memory: Memory, text: str, language: str) -> list[str]:
    """Sentences in another language that are the only ones to name an allergen.

    They stay, because a warning in the wrong language is better than none.
    """
    dishes = [dish["name"] for dish in memory["known_dishes"].values()]
    told = name_allergens(" ".join(refusal["refused"] for refusal in turn.refusals), dishes)
    others = [it for it in split_sentences(text) if not is_readable(it, language)]
    return [it for it in others if name_allergens(it, dishes) - told]


def describe_result(turn: Turn, language: str) -> str:
    """One line about what the app shows after this turn."""
    texts = TEXTS[language]
    if offer := get_offer(turn):
        return texts["closest" if offer.is_over_limit else "options"]
    if turn.has_changed_cart:
        return texts["cart_changed"]
    calls = turn.record.tool_calls
    has_order = any(it["ok"] and it["name"] in {"track_order", "cancel_order"} for it in calls)
    return texts["order_status"] if has_order else ""


def fix_language(turn: Turn, memory: Memory, text: str, language: str) -> str:
    """Replaces what the user can't read with what the code knows about the turn."""
    kept = keep_readable(text, language)
    if kept == text:
        return text
    facts, offer = list_facts(turn, memory, language), get_offer(turn)
    warnings = find_warnings(turn, memory, text, language)
    if turn.preview and is_preview_waiting(memory) and not offer:
        line = describe_preview(turn.preview, language)
    elif kept and not (offer and offer.is_over_limit):
        line = kept
    else:
        fallback = TEXTS[language]["what_else" if facts else "no_answer"]
        line = describe_result(turn, language) or ("" if warnings else fallback)
    return " ".join(it for it in [*facts, line, *warnings] if it)


def fix_question(
    turn: Turn, memory: Memory, question: str, options: list[str], language: str
) -> tuple[str, list[str]]:
    texts = TEXTS[language]
    readable = [option for option in options if is_readable(option, language)]
    if is_readable(question, language):
        return question, readable
    asked = question
    if any(refusal["code"] == "different_restaurant" for refusal in turn.refusals):
        question, readable = texts["new_cart"], texts["new_cart_options"]
    elif get_offer(turn) and not turn.refused:
        question = describe_result(turn, language)
    elif len(readable) > 1:
        question = texts["which_one"]
    else:
        question, readable = QUESTIONS[language].values()
    told = [*list_facts(turn, memory, language), *find_warnings(turn, memory, asked, language)]
    if kept := keep_readable(asked, language):
        told.append(kept)
    return " ".join([*told, question]), readable
