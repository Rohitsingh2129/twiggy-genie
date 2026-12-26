from dataclasses import dataclass, field


@dataclass
class TurnRecord:
    tool_calls: list[dict] = field(default_factory=list)
    llm_requests: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    duration_ms: int = 0
    error: str | None = None
