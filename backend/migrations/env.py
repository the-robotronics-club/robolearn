from alembic import context

from robolearn import models  # noqa: F401  (registers the tables)
from robolearn.db import Base, UTCDateTime, engine


def render_item(kind, item, autogen_context):
    """Write UTCDateTime columns as plain DateTime so migrations do not import application code."""
    if kind == "type" and isinstance(item, UTCDateTime):
        return "sa.DateTime(timezone=True)"
    return False


with engine.connect() as connection:
    context.configure(
        connection=connection, target_metadata=Base.metadata, render_item=render_item,
        render_as_batch=connection.dialect.name == "sqlite",
    )
    with context.begin_transaction():
        context.run_migrations()
