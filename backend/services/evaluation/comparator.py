def matches(actual: str, expected: str) -> bool:
    return actual.replace('\r\n', '\n').rstrip('\n') == expected.replace('\r\n', '\n').rstrip('\n')
