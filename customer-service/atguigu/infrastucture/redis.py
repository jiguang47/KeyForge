import redis.asyncio as redis

from atguigu.common.settings import get_settings

redis_client = redis.Redis(host=get_settings().redis_host, port=6379, decode_responses=True)
