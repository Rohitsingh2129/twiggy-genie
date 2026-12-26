from dataclasses import dataclass, field


@dataclass
class TurnRecord:
    tool_calls: list[dict] = field(default_factory=list)
    llm_requests: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    tokens_by_model: dict[str, dict[str, int]] = field(default_factory=dict)
    duration_ms: int = 0
    error: str | None = None

    def add_usage(self, model: str, usage: dict) -> None:
        used = {
            "input": usage.get("input_tokens", 0),
            "cached_input": usage.get("input_token_details", {}).get("cache_read", 0),
            "output": usage.get("output_tokens", 0),
        }
        self.input_tokens += used["input"]
        self.output_tokens += used["output"]
        total = self.tokens_by_model.setdefault(model, dict.fromkeys(used, 0))
        for name, count in used.items():
            total[name] += count

    def get_usage(self) -> dict:
        return {
            "llm_requests": self.llm_requests,
            "tool_calls": len(self.tool_calls),
            "duration_ms": self.duration_ms,
            "tokens_by_model": self.tokens_by_model,
        }
