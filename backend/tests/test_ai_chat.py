import pytest
import ai_chat

from ai_chat import (
    BaseProvider,
    ChatError,
    ChatService,
    MAX_TOTAL_TOKENS,
    ProviderFailure,
    ProviderResult,
    SlidingWindowRateLimiter,
    conservative_token_count,
    output_budget,
    GeminiProvider,
)


class FakeProvider(BaseProvider):
    def __init__(self, name, input_tokens=500, result=None, failure=None):
        self.name = name
        self.input_tokens = input_tokens
        self.result = result or ProviderResult("ok", input_tokens, 100)
        self.failure = failure
        self.calls = []

    def count_input(self, system_prompt, message):
        self.calls.append(("count", system_prompt, message))
        return self.input_tokens

    def generate(self, system_prompt, message, max_output_tokens):
        self.calls.append(("generate", system_prompt, message, max_output_tokens))
        if self.failure:
            raise self.failure
        return self.result


def test_token_budget_boundary_examples():
    assert output_budget(500) == 1500
    assert output_budget(1900) == 100
    assert output_budget(2000) == 0
    assert output_budget(2500) == 0


def test_conservative_counter_counts_utf8_and_overhead():
    assert conservative_token_count("a", "đ") == 1 + len("đ".encode("utf-8")) + 32


def test_gemini_count_includes_system_prompt_and_keeps_key_out_of_url(monkeypatch):
    captured = {}

    def fake_post(url, headers, payload, timeout):
        captured.update(url=url, headers=headers, payload=payload, timeout=timeout)
        return {"totalTokens": 42}

    monkeypatch.setattr(ai_chat, "_post_json", fake_post)
    provider = GeminiProvider("super-secret", "gemini-3.8-flash", 5)

    assert provider.count_input("system", "user") == 42
    assert "super-secret" not in captured["url"]
    assert captured["headers"]["x-goog-api-key"] == "super-secret"
    request = captured["payload"]["generateContentRequest"]
    assert request["model"] == "models/gemini-3.8-flash"
    assert request["systemInstruction"]["parts"][0]["text"] == "system"
    assert request["contents"][0]["parts"][0]["text"] == "user"


def test_stateless_request_uses_only_system_and_current_message():
    provider = FakeProvider("primary")
    service = ChatService([provider], cooldown_seconds=0)

    response = service.ask_sync("  sửa lỗi hàm này  ")

    assert response["answer"] == "ok"
    assert provider.calls[0][2] == "sửa lỗi hàm này"
    assert provider.calls[1][2] == "sửa lỗi hàm này"
    assert provider.calls[1][3] == 1500
    assert response["usage"]["total_tokens"] == 600
    assert response["usage"]["limit"] == MAX_TOTAL_TOKENS


def test_fallback_when_failed_provider_reports_zero_usage():
    primary = FakeProvider("primary", failure=ProviderFailure("rate_limited", True, 0))
    backup = FakeProvider("backup", input_tokens=400, result=ProviderResult("backup answer", 400, 80))
    service = ChatService([primary, backup], cooldown_seconds=60)

    response = service.ask_sync("question")

    assert response["provider"] == "backup"
    assert response["fallback_used"] is True
    assert response["attempts"] == [
        {"provider": "primary", "status": "rate_limited"},
        {"provider": "backup", "status": "success"},
    ]


def test_fallback_when_primary_is_rejected_non_retryable():
    primary = FakeProvider("primary", failure=ProviderFailure("provider_rejected", False, 0, "404 model not found"))
    backup = FakeProvider("backup", input_tokens=300, result=ProviderResult("groq answer", 300, 50))
    service = ChatService([primary, backup], cooldown_seconds=60)

    response = service.ask_sync("test question")

    assert response["provider"] == "backup"
    assert response["answer"] == "groq answer"
    assert response["fallback_used"] is True
    assert response["attempts"] == [
        {"provider": "primary", "status": "provider_rejected", "error": "404 model not found"},
        {"provider": "backup", "status": "success"},
    ]


def test_unknown_failed_usage_fallback_to_backup():
    primary = FakeProvider("primary", failure=ProviderFailure("network_error", True, None, "The read operation timed out"))
    backup = FakeProvider("backup", input_tokens=300, result=ProviderResult("answer from groq backup", 300, 50))
    service = ChatService([primary, backup], cooldown_seconds=60)

    res = service.ask_sync("question")
    assert res["answer"] == "answer from groq backup"
    assert res["provider"] == "backup"
    assert res["fallback_used"] is True


def test_rejects_input_that_leaves_no_output_budget():
    provider = FakeProvider("primary", input_tokens=2000)
    service = ChatService([provider])

    with pytest.raises(ChatError) as caught:
        service.ask_sync("too long")

    assert caught.value.status_code == 400
    assert all(call[0] != "generate" for call in provider.calls)


def test_rate_limiter_sliding_window():
    now = [10.0]
    limiter = SlidingWindowRateLimiter(limit=2, window_seconds=60, clock=lambda: now[0])
    limiter.check("user")
    limiter.check("user")
    with pytest.raises(ChatError) as caught:
        limiter.check("user")
    assert caught.value.status_code == 429

    now[0] = 71.0
    limiter.check("user")


def test_refuses_when_question_is_over_2000_tokens():
    provider = FakeProvider("primary")
    service = ChatService([provider])

    # 2500 tokens ~ 2500 * 3.5 = 8750 chars
    long_question = "Đây là một câu hỏi rất dài. " * 350
    with pytest.raises(ChatError) as caught:
        service.ask_sync(long_question)

    assert caught.value.status_code == 400
    assert "quá dài" in str(caught.value).lower()
    assert all(call[0] != "generate" for call in provider.calls)


def test_cuts_answer_when_exceeding_token_limit():
    # Input takes 1800 tokens, leaving only 200 tokens
    long_answer = "Từ " * 600  # very long answer
    provider = FakeProvider("primary", input_tokens=1800, result=ProviderResult(long_answer, 1800, 600))
    service = ChatService([provider])

    response = service.ask_sync("câu hỏi ngắn")
    assert "đã được cắt ngắn" in response["answer"]
    assert response["usage"]["output_tokens"] <= 200
    assert response["usage"]["total_tokens"] <= MAX_TOTAL_TOKENS


def test_refuses_when_session_tokens_exhausted():
    provider = FakeProvider("primary")
    service = ChatService([provider])

    with pytest.raises(ChatError) as caught:
        service.ask_sync("câu hỏi bất kỳ", session_tokens_used=2000)

    assert caught.value.status_code == 400
    assert "hết hạn mức 2.000 tokens" in str(caught.value).lower()
    assert all(call[0] != "generate" for call in provider.calls)


def test_refuses_when_question_exceeds_remaining_session_budget():
    provider = FakeProvider("primary", input_tokens=80)
    service = ChatService([provider])

    # Session only has 50 tokens remaining
    with pytest.raises(ChatError) as caught:
        service.ask_sync("câu hỏi ngắn nhưng vượt quá 50 tokens", session_tokens_used=1950)

    assert caught.value.status_code == 400
    assert "vượt quá số token còn lại" in str(caught.value).lower()
    assert all(call[0] != "generate" for call in provider.calls)


def test_cuts_answer_when_exceeding_remaining_session_budget():
    # Session already used 1500 tokens -> remaining budget is 500 tokens
    long_answer = "Giải thích chi tiết " * 100
    provider = FakeProvider("primary", input_tokens=300, result=ProviderResult(long_answer, 300, 400))
    service = ChatService([provider])

    response = service.ask_sync("câu hỏi", session_tokens_used=1500)
    assert response["usage"]["output_tokens"] <= 200
    assert response["usage"]["session_total_tokens"] <= MAX_TOTAL_TOKENS
    assert response["usage"]["session_remaining_tokens"] >= 0
