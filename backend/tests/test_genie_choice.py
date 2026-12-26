import pytest

from app.genie.choice import (
    adds_besides,
    find_mentioned,
    find_named,
    find_pick,
    is_delegating,
    is_plain_removal,
    says_words,
    wants_others,
)
from app.genie.limits import change_limit, find_limit, removes_limit


@pytest.mark.parametrize(
    "text, limit",
    [
        ("a dessert under 150", 150),
        ("something spicy below ₹1,200 please", 1200),
        ("budget 500", 500),
        ("my budget is around rs. 450", 450),
        ("lunch for two, 600 max", 600),
        ("not more than 250", 250),
        ("between 200 and 400", 400),
        ("budget 500 to 600", 600),
        ("biryani under 2k", 2000),
        ("not 300, under 400", 400),
        ("increase my budget to 700", 700),
        ("300 ke andar kuch teekha", 300),
        ("250 se kam mein dosa", 250),
        ("400 tak ka khana", 400),
        ("mera budget 350 hai", 350),
        ("500 ka budget hai", 500),
        ("200 rupaye mein kya milega", 200),
        ("300 के अंदर कुछ तीखा", 300),
        ("३०० से कम", 300),
        ("मेरा बजट ₹450 है", 450),
        ("200 रुपये में डोसा", 200),
        ("under 300 in 30 minutes", 300),
        ("something under 30 minutes", None),
        ("30 minute ke andar", None),
        ("30 मिनट के अंदर", None),
        ("under 500 calories", None),
        ("biryani for 10 people", None),
        ("make it two", None),
        ("order 10 paneer biryanis", None),
        ("over 300 is fine", None),
        ("within 5 km", None),
        ("my budget for 2 people is 500", 500),
        ("budget for 2 is 500", 500),
        ("no limit, add 2 dosas", None),
        ("increase my budget by 200", None),
        ("remove the ₹300 limit", None),
        ("forget the 300 budget, make it 500", 500),
        ("budget 700 tak badha do", 700),
    ],
)
def test_limits(text, limit):
    assert find_limit(text) == limit


@pytest.mark.parametrize(
    "text, is_removed",
    [
        ("no limit", True),
        ("remove the ₹300 limit", True),
        ("forget the 300 budget", True),
        ("forget the budget", True),
        ("price doesn't matter", True),
        ("budget hata do", True),
        ("koi limit nahi", True),
        ("कोई बजट नहीं", True),
        ("no, my budget is 400", False),
        ("no onions", False),
        ("something cheap", False),
    ],
)
def test_removed_limits(text, is_removed):
    assert removes_limit(text) is is_removed


@pytest.mark.parametrize(
    "text, limit",
    [
        ("increase my budget by 200", 500),
        ("reduce the limit by ₹100", 200),
        ("budget 200 badha do", 500),
        ("बजट 100 बढ़ा दो", 400),
        ("budget 500", None),
        ("add 2 dosas", None),
    ],
)
def test_moved_limits(text, limit):
    assert change_limit(text, 300) == limit
    assert change_limit(text, None) is None


@pytest.mark.parametrize(
    "text",
    ["any alternative?", "something else", "cheaper", "show me other options", "any other dish?"]
    + ["kuch aur dikhao", "aur options", "koi dusra", "कुछ और दिखाओ", "isse sasta", "what else?"]
    + ["is there a cheaper one?", "another restaurant please", "anything cheaper"],
)
def test_asking_for_others(text):
    assert wants_others(text)


@pytest.mark.parametrize(
    "text",
    ["add another dosa", "nothing else", "make it two", "I want a masala dosa", "yes", "one more"]
    + ["bas, aur kuch nahi", "और कुछ नहीं", "I don't want anything else, preview my order"]
    + ["I don't have any other allergies, add the masala dosa"],
)
def test_not_asking_for_others(text):
    assert not wants_others(text)


@pytest.mark.parametrize(
    "text, is_delegated",
    [
        ("you choose", True),
        ("surprise me!", True),
        ("whatever you like", True),
        ("aap hi choose karo", True),
        ("kuch bhi chalega", True),
        ("आप ही चुनो", True),
        ("something nice", False),
        ("I'll choose myself", False),
        ("anything spicy?", False),
    ],
)
def test_delegating(text, is_delegated):
    assert is_delegating(text) is is_delegated


@pytest.mark.parametrize(
    "text, is_removal",
    [
        ("remove the dosa", True),
        ("dosa hata do", True),
        ("डोसा हटा दो", True),
        ("remove the dosa and add idli", False),
        ("swap the dosa for idli", False),
        ("the second one", False),
    ],
)
def test_plain_removals(text, is_removal):
    assert is_plain_removal(text) is is_removal


def make_option(dish_id, name, place, price, rating, eta, spice):
    keys = "id name restaurant_name price rating eta_minutes spice_level".split()
    return dict(zip(keys, (dish_id, name, place, price, rating, eta, spice), strict=True))


OPTIONS = [
    make_option("D1", "Masala Dosa (Large)", "Spice House 7", 220, 4.6, 30, 3),
    make_option("D2", "Mysore Masala Dosa", "Dosa Darbar 58", 180, 4.8, 35, 4),
    make_option("D3", "Idli Sambar", "Spice House 7", 120, 4.1, 20, 1),
]


@pytest.mark.parametrize(
    "text, picked",
    [
        ("the second one", "D2"),
        ("Second one please", "D2"),
        ("2nd", "D2"),
        ("2", "D2"),
        ("option 3", "D3"),
        ("the last one", "D3"),
        ("doosra wala", "D2"),
        ("दूसरा वाला", "D2"),
        ("the cheapest", "D3"),
        ("sabse sasta wala", "D3"),
        ("the cheapest dosa", "D2"),
        ("top rated one", "D2"),
        ("the fastest", "D3"),
        ("idli", "D3"),
        ("add the mysore masala dosa", "D2"),
        ("two of the first one", "D1"),
        ("masala dosa", None),
        ("the first two", None),
        ("the fifth one", None),
        ("cheaper", None),
        ("biryani", None),
        ("cheapest biryani", None),
        ("is the second one spicy?", None),
        ("make it two", None),
        ("yes", None),
        ("something spicy", None),
    ],
)
def test_picks(text, picked):
    found = find_pick(text, OPTIONS)
    assert (found and found["id"]) == picked


def test_yes_picks_only_a_single_option():
    assert find_pick("yes, add it", OPTIONS[:1])["id"] == "D1"
    assert find_pick("make it two", OPTIONS[:1]) is None
    assert find_pick("yes", []) is None


@pytest.mark.parametrize(
    "query, text, is_said",
    [
        ("masala dosa", "मुझे मसाला डोसा चाहिए", True),
        ("chicken biryani", "चिकन बिरयानी", True),
        ("gulab jamun", "गुलाब जामुन", True),
        ("paneer pizza", "एक पनीर पिज़्ज़ा", True),
        ("gulab jamun", "कुछ मीठा खिलाओ", False),
        ("masala dosa", "one Masala Dosa please", True),
        ("gulab jamun", "something sweet", False),
    ],
)
def test_words_the_user_said(query, text, is_said):
    assert says_words(query, text) is is_said


@pytest.mark.parametrize(
    "text, is_besides",
    [
        ("keep it, and also add a garlic naan", True),
        ("the first one too", True),
        ("the first one", False),
        ("swap it, and add a naan too", False),
    ],
)
def test_adding_besides(text, is_besides):
    assert adds_besides(text) is is_besides


def test_named_dishes():
    def named(query, text, options=OPTIONS):
        return [option["id"] for option in find_named(options, query, text)]

    assert named("idli sambar", "I want an idli sambar") == ["D3"]
    assert named("masala dosa", "masala dosa please") == ["D1"]
    assert named("dosa", "a dosa") == ["D1", "D2"]
    assert named("dosa spice house", "dosa from spice house") == ["D1"]
    assert named("dosa", "something nice") == []
    assert named(None, "something spicy") == []
    assert named("spice house", "order from spice house") == []
    full = [*OPTIONS[1:], *OPTIONS[:1] * 3]
    assert len(named("masala dosa", "masala dosa", full)) > 1


def test_the_dish_a_message_is_about():
    names = {"D1": "Masala Dosa (Large)", "D2": "Mysore Masala Dosa", "D3": "Idli Sambar"}
    assert find_mentioned(names, "make the idli two") == {"D3"}
    assert find_mentioned(names, "two masala dosas") == {"D1"}
    assert find_mentioned(names, "is the mysore one spicy?") == {"D2"}
    assert find_mentioned(names, "two mysore dosas and three idlis") == {"D2", "D3"}
    assert find_mentioned(names, "make the dosa two") == set()
    assert find_mentioned(names, "make it two") == set()
    sizes = {"D1": "Lemon Rice (Large)", "D2": "Lemon Rice (Combo)"}
    assert find_mentioned(sizes, "the lemon rice") == set()
    assert find_mentioned(sizes, "the large lemon rice") == {"D1"}
