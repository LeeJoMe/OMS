from app.domain.order_rules import consolidate_quantities

def test_single_line_is_unchanged():
    assert consolidate_quantities([("a", 2)]) == {"a": 2}

def test_duplicate_lines_are_summed():
    assert consolidate_quantities([("a", 2), ("a", 3)]) == {"a": 5}

def test_different_products_stay_separate():
    assert consolidate_quantities([("a", 2), ("b", 1)]) == {"a": 2, "b": 1}

def test_empty_input_gives_empty_result():
    assert consolidate_quantities([]) == {}