DIETS={"veg","jain","eggetarian","nonveg"}

def dish_conflicts(diet, allergens,dish):
    if diet is None:
        return ["Choose your diet in your profile first"]
    if diet not in DIETS:
        raise ValueError(f"Unknown diet: {diet}")
    conflicts=[]

    if diet=="jain" and not dish.jain_friendly:
        conflicts.append("Not Jain-friendly")
    elif diet=="veg" and dish.veg_type!="veg":
        conflicts.append("Not vegetarian")
    elif diet=="eggetarian" and dish.veg_type=="nonveg":
        conflicts.append("contains meat or fish")

    for allergen in allergens:
        if allergen in dish.allergens:
            conflicts.append(f"Contains {allergen.replace('_', ' ')}")

    return conflicts