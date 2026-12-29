"""Log files that more than one process writes to."""

import shutil
from logging.handlers import RotatingFileHandler


class SharedRotatingFileHandler(RotatingFileHandler):
    """
    Starts a new log file by copying the full one and emptying it.

    The standard handler renames the file. Windows refuses that while another
    process has it open, and `runserver` always runs two processes, so once the
    file was full every log line failed with "being used by another process".
    Every process appends to the same file, so after it is emptied they all
    carry on in it. A line written during the copy itself can be lost; the
    console still has it.
    """

    def rotate(self, source, dest):
        shutil.copyfile(source, dest)
        with open(source, "r+b") as full:
            full.truncate(0)
