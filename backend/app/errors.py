class TwiggyError(Exception):
    """A refusal. The code is for the app, and the message is shown to the user."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
