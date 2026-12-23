FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv

# Install only the dependencies, so code changes keep this layer cached.
COPY pyproject.toml .
RUN python -c "import tomllib; print('\n'.join(tomllib.load(open('pyproject.toml', 'rb'))['project']['dependencies']))" > /tmp/requirements.txt \
    && pip install --no-cache-dir -r /tmp/requirements.txt \
    && rm /tmp/requirements.txt \
    && useradd --system --no-create-home appuser

COPY alembic.ini .
COPY alembic ./alembic
COPY app ./app
COPY scripts/create_admin.py ./scripts/create_admin.py
# Compiled now, not again on every start.
RUN python -m compileall -q app

USER appuser
EXPOSE 8000
CMD ["python", "-m", "app.start"]
