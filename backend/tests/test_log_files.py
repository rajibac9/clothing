import logging

from common.log_files import SharedRotatingFileHandler


def _line(text):
    return logging.LogRecord("t", logging.INFO, __file__, 1, text, None, None)


def test_a_full_log_starts_again_while_another_process_has_it_open(tmp_path, monkeypatch):
    """Two handlers on one file, as `runserver` has. On Windows a rename fails here."""

    def fail(self, record):
        raise

    monkeypatch.setattr(logging.Handler, "handleError", fail)
    path = tmp_path / "django.log"
    first, second = (
        SharedRotatingFileHandler(path, maxBytes=200, backupCount=2) for _ in range(2)
    )
    try:
        for number in range(12):
            first.emit(_line(f"first {number} " + "x" * 30))
            second.emit(_line(f"second {number} " + "x" * 30))
    finally:
        first.close()
        second.close()

    assert path.stat().st_size <= 200
    assert (tmp_path / "django.log.1").exists()
    assert (tmp_path / "django.log.2").exists()
    assert "second 11" in path.read_text()
