from dataclasses import dataclass, field
from uuid import uuid4


@dataclass
class TurnRecord:
    id: str = field(default_factory=lambda: uuid4().hex)
    models: list[str] = field(default_factory=list)  # whose answers were used
    tool_calls: list[dict] = field(default_factory=list)
    llm_requests: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    tokens_by_model: dict[str, dict[str, int]] = field(default_factory=dict)
    duration_ms: int = 0
    error: str | None = None

    def add_model(self, name: str) -> None:
        if name not in self.models:
            self.models.append(name)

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

    def list_tool_calls(self) -> list[dict]:
        """Without the inputs, which can hold the user's words."""
        return [{key: it[key] for key in ("name", "ok", "duration_ms")} for it in self.tool_calls]

    def get_usage(self) -> dict:
        return {
            "llm_requests": self.llm_requests,
            "tool_calls": len(self.tool_calls),
            "duration_ms": self.duration_ms,
            "tokens_by_model": self.tokens_by_model,
        }
