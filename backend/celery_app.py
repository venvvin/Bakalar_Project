import os
from celery import Celery

celery_app = Celery("bakalarka", broker=os.getenv("REDIS_URL", "redis://127.0.0.1:6379/0"), include=["tasks.evaluation_tasks"])
celery_app.conf.update(task_ignore_result=True, task_serializer="json", accept_content=["json"], worker_prefetch_multiplier=1, broker_connection_retry_on_startup=True, task_publish_retry=False, broker_transport_options={"socket_connect_timeout": 3, "socket_timeout": 3})
